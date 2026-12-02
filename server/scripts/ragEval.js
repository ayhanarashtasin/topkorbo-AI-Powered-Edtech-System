#!/usr/bin/env node
'use strict';

/**
 * Retrieval evaluation for the Reading Books RAG.
 *
 *   node scripts/ragEval.js --generate <bookId> [--n 30]
 *       Samples passages from the book's active index and asks the LLM to write
 *       one student-style question per passage (same language as the passage).
 *       Saves scripts/rag-eval/<bookId>.json — review/edit it by hand: real
 *       student questions make a far better test than synthetic ones.
 *
 *   node scripts/ragEval.js [<bookId>] [--k 6] [--no-rerank]
 *       Runs every question through the live retriever and reports
 *       hit@k (an expected page is among the retrieved pages) and MRR.
 *       Use --no-rerank to measure what the reranker adds.
 *
 * Eval file format:
 *   { "bookId": "...", "questions": [ { "question": "...", "pages": [12, 13], "scope": "book" } ] }
 */

const path = require('path');
const fs = require('fs');

require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const dns = require('node:dns');

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const positional = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && !['--no-rerank', '--generate'].includes(args[i - 1])));

if (flag('no-rerank')) process.env.RAG_RERANK = 'false';

const EVAL_DIR = path.resolve(__dirname, 'rag-eval');

async function connect() {
  const mongoose = require('mongoose');
  if (process.env.MONGODB_DNS_SERVERS !== 'system') {
    dns.setServers((process.env.MONGODB_DNS_SERVERS || '8.8.8.8,1.1.1.1').split(','));
  }
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  return mongoose;
}

async function generate(bookId, n) {
  const BookKnowledge = require('../models/BookKnowledge');
  const BookChunk = require('../models/BookChunk');
  const { generateJson } = require('../services/groqService');

  const knowledge = await BookKnowledge.findOne({ bookId }).lean();
  if (!knowledge?.activeBuildId) throw new Error('Book has no active index yet');
  const chunks = await BookChunk.aggregate([
    { $match: { bookId: knowledge.bookId, buildId: knowledge.activeBuildId, kind: 'chunk', tokenCount: { $gte: 80 } } },
    { $sample: { size: n } },
    { $project: { text: 1, pageNumbers: 1, pageStart: 1, pageEnd: 1 } }
  ]);

  const questions = [];
  for (const chunk of chunks) {
    try {
      const { json } = await generateJson({
        prompt: [
          'Write ONE question a student might ask a tutor that is answered by this textbook passage.',
          'Use the same language as the passage. Ask about a specific fact/concept in it.',
          'Do NOT copy a full sentence from the passage; paraphrase like a real student would.',
          'Return JSON: {"question":"..."}',
          '',
          chunk.text.slice(0, 2500)
        ].join('\n'),
        temperature: 0.4,
        maxTokens: 300
      });
      const question = String(json?.question || '').trim();
      if (question) {
        questions.push({
          question,
          pages: chunk.pageNumbers?.length ? chunk.pageNumbers : [chunk.pageStart],
          scope: 'book',
          synthetic: true
        });
        process.stdout.write('.');
      }
    } catch (err) {
      process.stdout.write('x');
    }
  }
  fs.mkdirSync(EVAL_DIR, { recursive: true });
  const file = path.join(EVAL_DIR, `${bookId}.json`);
  fs.writeFileSync(file, JSON.stringify({ bookId: String(bookId), questions }, null, 2));
  console.log(`\nWrote ${questions.length} questions to ${file}`);
}

async function evaluate(files, k) {
  const { retrieveRelevantChunks } = require('../services/bookRagService');
  const { routeQuery } = require('../services/rag/queryRouter');
  const totals = { n: 0, hits: 0, rr: 0, ms: 0 };

  for (const file of files) {
    const spec = JSON.parse(fs.readFileSync(file, 'utf8'));
    const book = { n: 0, hits: 0, rr: 0 };
    const misses = [];
    for (const item of spec.questions || []) {
      const scope = item.scope || 'book';
      const route = { ...routeQuery({ question: item.question, scope }), finalK: k };
      const started = Date.now();
      const chunks = await retrieveRelevantChunks({
        bookId: spec.bookId,
        chapterId: item.chapterId,
        question: item.question,
        scope,
        route
      });
      totals.ms += Date.now() - started;
      const expected = new Set((item.pages || []).map(Number));
      // The retriever returns passages in page order for the LLM; rank them by
      // relevance score (reranker, else fused rank) to compute MRR.
      const passages = chunks
        .filter((c) => c.kind !== 'summary')
        .sort((a, b) => (b.rerankScore ?? b.fusedScore ?? 0) - (a.rerankScore ?? a.fusedScore ?? 0));
      let rank = 0;
      for (let i = 0; i < passages.length; i += 1) {
        const pages = passages[i].pageNumbers?.length ? passages[i].pageNumbers : [passages[i].pageStart];
        if (pages.some((p) => expected.has(Number(p)))) { rank = i + 1; break; }
      }
      book.n += 1;
      if (rank) { book.hits += 1; book.rr += 1 / rank; } else misses.push(item.question);
    }
    totals.n += book.n; totals.hits += book.hits; totals.rr += book.rr;
    console.log(`\n${path.basename(file)}: ${book.n} questions  hit@${k} ${(100 * book.hits / Math.max(1, book.n)).toFixed(1)}%  MRR ${(book.rr / Math.max(1, book.n)).toFixed(3)}`);
    for (const q of misses.slice(0, 5)) console.log(`   miss: ${q}`);
  }
  console.log(`\nOVERALL  ${totals.n} questions  hit@${k} ${(100 * totals.hits / Math.max(1, totals.n)).toFixed(1)}%  MRR ${(totals.rr / Math.max(1, totals.n)).toFixed(3)}  avg ${Math.round(totals.ms / Math.max(1, totals.n))} ms/query  rerank=${process.env.RAG_RERANK !== 'false'}`);
}

(async () => {
  const mongoose = await connect();
  try {
    if (flag('generate')) {
      const bookId = option('generate');
      if (!bookId) throw new Error('Usage: --generate <bookId> [--n 30]');
      await generate(new mongoose.Types.ObjectId(bookId), Number(option('n', 30)));
    } else {
      const k = Number(option('k', 6));
      const only = positional[0];
      const files = fs.existsSync(EVAL_DIR)
        ? fs.readdirSync(EVAL_DIR).filter((f) => f.endsWith('.json') && (!only || f.startsWith(only))).map((f) => path.join(EVAL_DIR, f))
        : [];
      if (!files.length) throw new Error(`No eval files in ${EVAL_DIR}. Create one with --generate <bookId>.`);
      await evaluate(files, k);
    }
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
