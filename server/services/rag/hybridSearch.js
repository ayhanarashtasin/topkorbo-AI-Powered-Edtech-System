'use strict';

/**
 * Hybrid retrieval: semantic (vector) + lexical (BM25), fused by rank.
 *
 * Tier 1  Atlas native $rankFusion (MongoDB 8.0+) — one round trip.
 * Tier 2  separate $vectorSearch / $search queries fused with RRF in Node
 *         (used if $rankFusion is unsupported or only one index is ready).
 * Tier 3  in-process cosine + BM25 over the scoped chunks (local dev, indexes
 *         still building, or a non-Atlas MongoDB).
 */

const mongoose = require('mongoose');
const { tokenize } = require('./textUtils');
const { getSearchIndexStatus, VECTOR_INDEX_NAME, TEXT_INDEX_NAME } = require('./searchIndexes');

const RRF_K = 60;
const LOCAL_MAX_CANDIDATES = 5000;
const loggedTiers = new Set();

function logTierOnce(tier, reason) {
  const key = `${tier}:${reason || ''}`;
  if (loggedTiers.has(key)) return;
  loggedTiers.add(key);
  console.log(`[hybridSearch] using ${tier}${reason ? ` (${reason})` : ''}`);
}

function toObjectId(value) {
  if (!value) return null;
  if (value instanceof mongoose.Types.ObjectId) return value;
  return mongoose.Types.ObjectId.isValid(value) ? new mongoose.Types.ObjectId(String(value)) : null;
}

/**
 * Normalised scope → the three filter dialects we need.
 * scope: { bookId, chapterId?, buildId?, kind: 'chunk'|'summary', pageRange?: {start,end} }
 */
function buildFilters(scope) {
  const bookId = toObjectId(scope.bookId);
  const chapterId = toObjectId(scope.chapterId);
  const kindIsSummary = scope.kind === 'summary';
  const range = scope.pageRange && Number(scope.pageRange.start) ? {
    start: Number(scope.pageRange.start),
    end: Number(scope.pageRange.end || scope.pageRange.start)
  } : null;

  // MQL (used by $vectorSearch.filter and by the local fallback)
  const mql = { bookId };
  if (chapterId) mql.chapterId = chapterId;
  if (scope.buildId) mql.buildId = scope.buildId;
  // Legacy chunks (pre-v2) have no `kind`, so "not summary" rather than "= chunk".
  mql.kind = kindIsSummary ? 'summary' : { $ne: 'summary' };
  if (range) {
    mql.pageStart = { $lte: range.end };
    mql.pageEnd = { $gte: range.start };
  }

  // Atlas Search compound filter
  const searchFilter = [{ equals: { path: 'bookId', value: bookId } }];
  if (chapterId) searchFilter.push({ equals: { path: 'chapterId', value: chapterId } });
  if (scope.buildId) searchFilter.push({ equals: { path: 'buildId', value: scope.buildId } });
  if (kindIsSummary) searchFilter.push({ equals: { path: 'kind', value: 'summary' } });
  if (range) {
    searchFilter.push({ range: { path: 'pageStart', lte: range.end } });
    searchFilter.push({ range: { path: 'pageEnd', gte: range.start } });
  }
  const searchMustNot = kindIsSummary ? [] : [{ equals: { path: 'kind', value: 'summary' } }];

  return { mql, searchFilter, searchMustNot };
}

const RESULT_PROJECTION = {
  bookId: 1, chapterId: 1, kind: 1, level: 1, nodeId: 1, nodeTitle: 1, topicId: 1, heading: 1,
  chunkIndex: 1, pageStart: 1, pageEnd: 1, pageNumbers: 1, text: 1, context: 1
};

function vectorStage({ queryVector, mql, limit }) {
  return {
    $vectorSearch: {
      index: VECTOR_INDEX_NAME,
      path: 'embedding',
      queryVector,
      numCandidates: Math.max(150, limit * 10),
      limit,
      filter: mql
    }
  };
}

function textStage({ queryText, searchFilter, searchMustNot, bengali }) {
  const path = bengali ? ['searchText', { value: 'searchText', multi: 'bn' }] : 'searchText';
  return {
    $search: {
      index: TEXT_INDEX_NAME,
      compound: {
        must: [{ text: { query: queryText, path } }],
        filter: searchFilter,
        ...(searchMustNot.length ? { mustNot: searchMustNot } : {})
      }
    }
  };
}

/** Reciprocal Rank Fusion over several ranked lists of docs with `_id`. */
function reciprocalRankFusion(lists, weights = []) {
  const fused = new Map();
  lists.forEach((list, listIdx) => {
    const weight = weights[listIdx] ?? 1;
    list.forEach((doc, rank) => {
      const key = String(doc._id);
      const entry = fused.get(key) || { doc, score: 0 };
      entry.score += weight / (RRF_K + rank + 1);
      fused.set(key, entry);
    });
  });
  return [...fused.values()]
    .sort((a, b) => b.score - a.score)
    .map(({ doc, score }) => ({ ...doc, fusedScore: score }));
}

function cosine(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) return 0;
  let dot = 0; let na = 0; let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Okapi BM25 over an in-memory candidate set. Returns docs ranked, score > 0 only. */
function bm25Rank(queryText, docs, { k1 = 1.2, b = 0.75 } = {}) {
  const queryTokens = Array.from(new Set(tokenize(queryText)));
  if (!queryTokens.length || !docs.length) return [];
  const docTokens = docs.map((doc) => tokenize(doc.searchText || `${doc.context || ''} ${doc.text || ''}`));
  const avgLen = docTokens.reduce((sum, t) => sum + t.length, 0) / docs.length || 1;
  const df = new Map();
  for (const tokens of docTokens) {
    for (const token of new Set(tokens)) df.set(token, (df.get(token) || 0) + 1);
  }
  const scored = docs.map((doc, i) => {
    const tokens = docTokens[i];
    const tf = new Map();
    for (const token of tokens) tf.set(token, (tf.get(token) || 0) + 1);
    let score = 0;
    for (const q of queryTokens) {
      const freq = tf.get(q);
      if (!freq) continue;
      const n = df.get(q) || 0;
      const idf = Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
      score += idf * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + (b * tokens.length) / avgLen)));
    }
    return { doc, score };
  });
  return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).map((s) => s.doc);
}

async function localSearch(Model, { mql, queryText, queryVector, limit }) {
  const docs = await Model.find(mql, { ...RESULT_PROJECTION, embedding: 1, searchText: 1 })
    .limit(LOCAL_MAX_CANDIDATES)
    .lean();
  if (!docs.length) return [];
  const byVector = queryVector
    ? docs.map((doc) => ({ doc, score: cosine(queryVector, doc.embedding) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit * 2)
      .map((s) => s.doc)
    : [];
  const byText = bm25Rank(queryText, docs).slice(0, limit * 2);
  const fused = reciprocalRankFusion([byVector, byText]).slice(0, limit);
  return fused.map(({ embedding, searchText, ...rest }) => rest);
}

/**
 * @param Model  the BookChunk mongoose model
 * @param scope  { bookId, chapterId?, buildId?, kind?, pageRange? }
 * @returns ranked chunks (best first), each with fusedScore and retrievalTier
 */
async function hybridSearch(Model, { scope, queryText, queryVector, limit = 30 }) {
  const { mql, searchFilter, searchMustNot } = buildFilters(scope);
  const status = await getSearchIndexStatus(Model.collection);
  const vectorReady = status.vector === 'ready' && Array.isArray(queryVector);
  const textReady = status.text === 'ready' && Boolean(String(queryText || '').trim());

  const tag = (docs, tier) => docs.map((doc, i) => ({ ...doc, fusedScore: doc.fusedScore ?? 1 / (RRF_K + i + 1), retrievalTier: tier }));

  if (vectorReady && textReady) {
    try {
      const docs = await Model.aggregate([
        {
          $rankFusion: {
            input: {
              pipelines: {
                vector: [vectorStage({ queryVector, mql, limit })],
                text: [textStage({ queryText, searchFilter, searchMustNot, bengali: status.bengali }), { $limit: limit }]
              }
            },
            combination: { weights: { vector: 1, text: 1 } }
          }
        },
        { $limit: limit },
        { $project: RESULT_PROJECTION }
      ]);
      logTierOnce('atlas-rankFusion');
      return tag(docs, 'atlas-rankFusion');
    } catch (err) {
      logTierOnce('atlas-rrf', `$rankFusion failed: ${err.message}`);
    }
  }

  if (vectorReady || textReady) {
    try {
      const [vectorDocs, textDocs] = await Promise.all([
        vectorReady
          ? Model.aggregate([vectorStage({ queryVector, mql, limit }), { $project: RESULT_PROJECTION }])
          : [],
        textReady
          ? Model.aggregate([
            textStage({ queryText, searchFilter, searchMustNot, bengali: status.bengali }),
            { $limit: limit },
            { $project: RESULT_PROJECTION }
          ])
          : []
      ]);
      logTierOnce('atlas-rrf');
      const fused = reciprocalRankFusion([vectorDocs, textDocs]).slice(0, limit);
      if (fused.length) return tag(fused, 'atlas-rrf');
    } catch (err) {
      logTierOnce('local', `Atlas search failed: ${err.message}`);
    }
  } else {
    logTierOnce('local', `indexes vector=${status.vector} text=${status.text}`);
  }

  return tag(await localSearch(Model, { mql, queryText, queryVector, limit }), 'local');
}

module.exports = {
  hybridSearch,
  reciprocalRankFusion,
  bm25Rank,
  cosine,
  buildFilters
};
