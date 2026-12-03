'use strict';

/**
 * Local sentence embeddings (no API cost).
 *
 * Default model: multilingual-e5-small (384 dims, 100+ languages incl. Bangla,
 * 512-token window). The previous default, all-MiniLM-L6-v2, is English-only
 * and truncates at 256 tokens.
 *
 * E5 models are trained with "query: " / "passage: " prefixes; using them
 * measurably improves retrieval, so callers must say which side they embed.
 */

const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || 'Xenova/multilingual-e5-small';
const EMBEDDING_DTYPE = process.env.EMBEDDING_DTYPE || 'q8';
const EMBEDDING_DIMENSIONS = Number(process.env.EMBEDDING_DIMENSIONS) || 384;
const USES_E5_PREFIXES = /e5/i.test(EMBEDDING_MODEL);
const BATCH_SIZE = 8;
const MAX_INPUT_CHARS = 3000; // ~512 tokens; the tokenizer truncates the rest anyway

// The ONNX models need ~500 MB of RAM. On small hosts (e.g. Render Free, 512 MB)
// set RAG_LOCAL_MODELS=false: questions then use keyword search only and new
// books are not indexed, instead of the process being OOM-killed.
const LOCAL_MODELS_ENABLED = String(process.env.RAG_LOCAL_MODELS || 'true').toLowerCase() !== 'false';

let extractorPromise = null;

function getExtractor() {
  if (!LOCAL_MODELS_ENABLED) {
    return Promise.reject(new Error('Local embedding model disabled (RAG_LOCAL_MODELS=false)'));
  }
  if (!extractorPromise) {
    extractorPromise = import('@huggingface/transformers')
      .then(({ pipeline }) => pipeline('feature-extraction', EMBEDDING_MODEL, { dtype: EMBEDDING_DTYPE }))
      .catch((err) => {
        extractorPromise = null; // allow a retry after a failed download
        throw err;
      });
  }
  return extractorPromise;
}

function toRows(output, expectedRows) {
  const rows = typeof output?.tolist === 'function' ? output.tolist() : output;
  const list = Array.isArray(rows?.[0]) ? rows : [rows];
  if (list.length !== expectedRows) {
    throw new Error(`Embedding batch returned ${list.length} rows, expected ${expectedRows}`);
  }
  return list.map((row) => row.flat(Infinity).map(Number));
}

function prepare(text, kind) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_INPUT_CHARS);
  if (!USES_E5_PREFIXES) return clean;
  return `${kind === 'query' ? 'query' : 'passage'}: ${clean}`;
}

async function embedBatch(texts, kind) {
  const extractor = await getExtractor();
  const vectors = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE).map((text) => prepare(text, kind));
    const output = await extractor(batch, { pooling: 'mean', normalize: true });
    vectors.push(...toRows(output, batch.length));
  }
  for (const vector of vectors) {
    if (vector.length !== EMBEDDING_DIMENSIONS || vector.some((n) => !Number.isFinite(n))) {
      throw new Error(`Invalid embedding (got ${vector.length} dims, expected ${EMBEDDING_DIMENSIONS})`);
    }
  }
  return vectors;
}

/** Embed a student question. */
async function embedQuery(text) {
  const [vector] = await embedBatch([text], 'query');
  return vector;
}

/** Embed many document passages, batched. */
function embedPassages(texts) {
  return embedBatch(texts, 'passage');
}

/** Backwards-compatible single-passage helper. */
async function embedText(text) {
  const [vector] = await embedBatch([text], 'passage');
  return vector;
}

/** Start the model download/load in the background (called at server start). */
function warmUpEmbeddings() {
  return getExtractor().then(() => true).catch((err) => {
    console.warn('[embeddingService] warm-up failed:', err.message);
    return false;
  });
}

module.exports = {
  embedQuery,
  embedPassages,
  embedText,
  warmUpEmbeddings,
  LOCAL_MODELS_ENABLED,
  EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS
};
