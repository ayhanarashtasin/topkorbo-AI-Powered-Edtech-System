'use strict';

/**
 * Creates and tracks the two Atlas search indexes the RAG pipeline needs on
 * `bookchunks`: a vector index (semantic) and a full-text index (BM25).
 *
 * Before this, no index existed even though books were marked
 * vectorIndexStatus: 'ready', so every question loaded every chunk of the book
 * into Node and scored it in JavaScript.
 */

const { EMBEDDING_DIMENSIONS } = require('../embeddingService');

const VECTOR_INDEX_NAME = process.env.MONGODB_VECTOR_INDEX || process.env.ATLAS_VECTOR_INDEX || 'book_chunk_vector_index';
const TEXT_INDEX_NAME = process.env.MONGODB_TEXT_INDEX || 'book_chunk_text_index';
const STATUS_TTL_MS = 60 * 1000;

const FILTER_PATHS = ['bookId', 'chapterId', 'buildId', 'kind', 'pageStart', 'pageEnd'];

function vectorDefinition() {
  return {
    fields: [
      { type: 'vector', path: 'embedding', numDimensions: EMBEDDING_DIMENSIONS, similarity: 'cosine' },
      ...FILTER_PATHS.map((path) => ({ type: 'filter', path }))
    ]
  };
}

function textDefinition({ withBengali }) {
  const searchText = withBengali
    ? { type: 'string', analyzer: 'lucene.standard', multi: { bn: { type: 'string', analyzer: 'lucene.bengali' } } }
    : { type: 'string', analyzer: 'lucene.standard' };
  return {
    mappings: {
      dynamic: false,
      fields: {
        searchText,
        bookId: { type: 'objectId' },
        chapterId: { type: 'objectId' },
        buildId: { type: 'token' },
        kind: { type: 'token' },
        pageStart: { type: 'number' },
        pageEnd: { type: 'number' }
      }
    }
  };
}

let cachedStatus = null;
let cachedAt = 0;
let ensurePromise = null;

async function listIndexes(collection) {
  return collection.listSearchIndexes().toArray();
}

async function createOrUpdate(collection, existing, spec) {
  const current = existing.find((idx) => idx.name === spec.name);
  if (!current) {
    await collection.createSearchIndex(spec);
    return 'created';
  }
  const same = JSON.stringify(current.latestDefinition || {}) === JSON.stringify(spec.definition);
  if (same) return 'unchanged';
  await collection.updateSearchIndex(spec.name, spec.definition);
  return 'updated';
}

/**
 * Idempotent. Safe to call on every start; returns quickly once indexes exist.
 * Never throws: on a non-Atlas MongoDB it just reports 'unavailable' and the
 * retriever falls back to in-process search.
 */
function ensureSearchIndexes(collection) {
  if (ensurePromise) return ensurePromise;
  ensurePromise = (async () => {
    try {
      const existing = await listIndexes(collection);
      const vectorResult = await createOrUpdate(collection, existing, {
        name: VECTOR_INDEX_NAME,
        type: 'vectorSearch',
        definition: vectorDefinition()
      });
      let textResult;
      try {
        textResult = await createOrUpdate(collection, existing, {
          name: TEXT_INDEX_NAME,
          type: 'search',
          definition: textDefinition({ withBengali: true })
        });
      } catch (err) {
        // Older clusters may not ship the Bengali analyzer: fall back to the
        // Unicode-aware standard analyzer, which still tokenises Bangla words.
        console.warn('[searchIndexes] Bengali analyzer unavailable, using lucene.standard only:', err.message);
        textResult = await createOrUpdate(collection, await listIndexes(collection), {
          name: TEXT_INDEX_NAME,
          type: 'search',
          definition: textDefinition({ withBengali: false })
        });
      }
      console.log(`[searchIndexes] vector index ${vectorResult}, text index ${textResult}`);
    } catch (err) {
      console.warn('[searchIndexes] Atlas search indexes unavailable, using in-process retrieval:', err.message);
    } finally {
      cachedAt = 0;
    }
  })();
  return ensurePromise;
}

/** { vector: 'ready'|'building'|'failed'|'missing'|'unavailable', text: ..., bengali: bool } */
async function getSearchIndexStatus(collection) {
  if (cachedStatus && Date.now() - cachedAt < STATUS_TTL_MS) return cachedStatus;
  const describe = (idx) => {
    if (!idx) return 'missing';
    if (idx.queryable) return 'ready';
    const status = String(idx.status || '').toLowerCase();
    return status === 'failed' ? 'failed' : 'building';
  };
  try {
    const list = await listIndexes(collection);
    const text = list.find((idx) => idx.name === TEXT_INDEX_NAME);
    cachedStatus = {
      vector: describe(list.find((idx) => idx.name === VECTOR_INDEX_NAME)),
      text: describe(text),
      bengali: Boolean(text?.latestDefinition?.mappings?.fields?.searchText?.multi?.bn)
    };
  } catch (_) {
    cachedStatus = { vector: 'unavailable', text: 'unavailable', bengali: false };
  }
  cachedAt = Date.now();
  return cachedStatus;
}

module.exports = {
  ensureSearchIndexes,
  getSearchIndexStatus,
  VECTOR_INDEX_NAME,
  TEXT_INDEX_NAME
};
