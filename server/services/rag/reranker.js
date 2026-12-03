'use strict';

/**
 * Cross-encoder reranker (local, multilingual). Reads the question and each
 * candidate chunk together, which is far more precise than comparing two
 * independent embeddings. In Anthropic's Contextual Retrieval study adding a
 * reranker took retrieval failures from -49% to -67%.
 *
 * Default model: mmarco-mMiniLMv2-L12 (118M params, multilingual incl. Bangla,
 * cross-lingual: a Bangla question correctly ranks English passages). Measured
 * on a 12-core CPU: 16 candidates in ~0.8 s.
 * For maximum quality set RAG_RERANK_MODEL=onnx-community/bge-reranker-v2-m3-ONNX
 * and RAG_RERANK_DTYPE=q8 (~570 MB, ~4 s per query on the same CPU).
 * Set RAG_RERANK=false to disable on very small servers.
 */

const { LOCAL_MODELS_ENABLED } = require('../embeddingService');

const ENABLED = LOCAL_MODELS_ENABLED && String(process.env.RAG_RERANK || 'true').toLowerCase() !== 'false';
const MODEL_ID = process.env.RAG_RERANK_MODEL || 'cross-encoder/mmarco-mMiniLMv2-L12-H384-v1';
const DTYPE = process.env.RAG_RERANK_DTYPE || (/mmarco/i.test(MODEL_ID) ? 'fp32' : 'q8');
const TIMEOUT_MS = Number(process.env.RAG_RERANK_TIMEOUT_MS) || 8000;
const MAX_DOC_CHARS = 1500;
const BATCH_SIZE = 8;

let loadPromise = null;
let loadFailed = false;

function load() {
  if (!loadPromise) {
    loadPromise = import('@huggingface/transformers')
      .then(async ({ AutoTokenizer, AutoModelForSequenceClassification }) => {
        const [tokenizer, model] = await Promise.all([
          AutoTokenizer.from_pretrained(MODEL_ID),
          AutoModelForSequenceClassification.from_pretrained(MODEL_ID, { dtype: DTYPE })
        ]);
        return { tokenizer, model };
      })
      .catch((err) => {
        loadFailed = true;
        loadPromise = null;
        console.warn('[reranker] model failed to load, reranking disabled for now:', err.message);
        throw err;
      });
  }
  return loadPromise;
}

async function scorePairs(query, docs) {
  const { tokenizer, model } = await load();
  const scores = [];
  for (let i = 0; i < docs.length; i += BATCH_SIZE) {
    const batch = docs.slice(i, i + BATCH_SIZE);
    const inputs = tokenizer(batch.map(() => query), {
      text_pair: batch,
      padding: true,
      truncation: true,
      max_length: 384
    });
    const { logits } = await model(inputs);
    scores.push(...logits.tolist().map((row) => Number(Array.isArray(row) ? row[0] : row)));
  }
  return scores;
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`rerank timed out after ${ms}ms`)), ms); })
  ]).finally(() => clearTimeout(timer));
}

/**
 * Re-order candidates by relevance to the query. Never throws: if the model is
 * unavailable or slow, the incoming (fused) order is returned unchanged.
 * @returns {{ chunks, reranked: boolean }}
 */
async function rerank(query, candidates, { topK } = {}) {
  const list = Array.isArray(candidates) ? candidates : [];
  const limit = topK || list.length;
  if (!ENABLED || list.length <= 1 || !String(query || '').trim()) {
    return { chunks: list.slice(0, limit), reranked: false };
  }
  try {
    const docs = list.map((chunk) => `${chunk.context ? `${chunk.context}\n` : ''}${chunk.text || ''}`.slice(0, MAX_DOC_CHARS));
    const scores = await withTimeout(scorePairs(query, docs), TIMEOUT_MS);
    const ranked = list
      .map((chunk, i) => ({ ...chunk, rerankScore: scores[i] }))
      .sort((a, b) => b.rerankScore - a.rerankScore);
    return { chunks: ranked.slice(0, limit), reranked: true };
  } catch (err) {
    if (!loadFailed) console.warn('[reranker] falling back to fused order:', err.message);
    return { chunks: list.slice(0, limit), reranked: false };
  }
}

function warmUpReranker() {
  if (!ENABLED) return Promise.resolve(false);
  return load().then(() => true).catch(() => false);
}

module.exports = {
  rerank,
  warmUpReranker,
  RERANK_ENABLED: ENABLED,
  RERANK_MODEL: MODEL_ID
};
