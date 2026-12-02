'use strict';

/**
 * Contextual Retrieval (Anthropic, 2024): before indexing, each chunk gets a
 * 1-2 sentence note that situates it in the book ("From Chapter 3, Mughal
 * Empire: describes Akbar's land-revenue reform..."). The note is embedded and
 * keyword-indexed together with the chunk, so a chunk that only says "he
 * introduced the system in 1580" can still be found by "Akbar revenue".
 *
 * Chunks are sent to the LLM in batches to keep the call count low; any batch
 * that fails falls back to a deterministic breadcrumb, so indexing never stops
 * because of the LLM.
 */

const { generateJson } = require('../groqService');
const { cleanText, detectScript } = require('./textUtils');

const ENABLED = String(process.env.RAG_CONTEXTUAL_CHUNKS || 'true').toLowerCase() !== 'false';
const BATCH_SIZE = 8;
const DOC_PREVIEW_CHARS = 6000;
const CHUNK_PREVIEW_CHARS = 1400;
const MAX_CONTEXT_CHARS = 400;
const DELAY_MS = Number(process.env.RAG_CONTEXT_DELAY_MS) || 0;

function breadcrumb({ bookTitle, chapterTitle, chunk }) {
  const pages = chunk.pageStart === chunk.pageEnd ? `p. ${chunk.pageStart}` : `pp. ${chunk.pageStart}-${chunk.pageEnd}`;
  return [bookTitle, chapterTitle, chunk.heading].map(cleanText).filter(Boolean).join(' › ') + ` (${pages})`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function contextualizeBatch({ bookTitle, chapterTitle, docPreview, batch }) {
  const language = detectScript(batch.map((c) => c.text).join(' ')) === 'en' ? 'English' : 'the same language as the chunk (Bangla stays Bangla)';
  const prompt = [
    `<document title="${cleanText(bookTitle)} — ${cleanText(chapterTitle)}">`,
    docPreview,
    '</document>',
    '',
    'Below are chunks taken from this document.',
    'For EACH chunk write 1-2 short sentences (max 50 words) that situate it within the document,',
    'to improve search retrieval: name the topic/section it belongs to and the key entities, terms or events it covers,',
    'resolving pronouns like "he", "this process", "the above" to what they refer to.',
    `Write in ${language}. Do not summarise the whole document. Do not invent facts not supported by the document.`,
    'Return JSON: {"contexts":[{"i":<chunk number>,"context":"..."}]}',
    '',
    ...batch.map((chunk, idx) => `<chunk i="${idx + 1}" heading="${cleanText(chunk.heading || '')}">\n${cleanText(chunk.text).slice(0, CHUNK_PREVIEW_CHARS)}\n</chunk>`)
  ].join('\n');

  const { json } = await generateJson({
    prompt,
    systemInstruction: 'You write short retrieval context notes for textbook chunks. Output ONLY valid JSON.',
    temperature: 0,
    maxTokens: 1800
  });
  const items = Array.isArray(json?.contexts) ? json.contexts : [];
  const byIndex = new Map();
  for (const item of items) {
    const i = Number(item?.i);
    const context = cleanText(item?.context || '').slice(0, MAX_CONTEXT_CHARS);
    if (Number.isInteger(i) && i >= 1 && i <= batch.length && context) byIndex.set(i, context);
  }
  return batch.map((_, idx) => byIndex.get(idx + 1) || '');
}

/**
 * Adds `context` (breadcrumb + LLM note) to every chunk, in place.
 * @returns {{ llmContexts: number, failedBatches: number }}
 */
async function contextualizeChunks({ bookTitle, chapterTitle, chapterText, chunks, onProgress }) {
  const docPreview = cleanText(chapterText).slice(0, DOC_PREVIEW_CHARS);
  let llmContexts = 0;
  let failedBatches = 0;

  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    let notes = batch.map(() => '');
    if (ENABLED && docPreview) {
      try {
        notes = await contextualizeBatch({ bookTitle, chapterTitle, docPreview, batch });
      } catch (err) {
        failedBatches += 1;
        console.warn('[contextualizer] batch failed, using breadcrumbs:', err.message);
      }
      if (DELAY_MS) await sleep(DELAY_MS);
    }
    batch.forEach((chunk, idx) => {
      const crumb = breadcrumb({ bookTitle, chapterTitle, chunk });
      chunk.context = notes[idx] ? `${crumb}. ${notes[idx]}` : crumb;
      if (notes[idx]) llmContexts += 1;
    });
    if (typeof onProgress === 'function') await onProgress(Math.min(i + BATCH_SIZE, chunks.length), chunks.length);
  }

  return { llmContexts, failedBatches };
}

module.exports = {
  contextualizeChunks,
  breadcrumb,
  CONTEXTUAL_ENABLED: ENABLED
};
