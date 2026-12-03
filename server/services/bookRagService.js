'use strict';

/**
 * Book RAG pipeline (v2).
 *
 * Indexing (per book, in the background):
 *   PDF ─► text layer, or OCR for scanned / garbled pages (pdfService, ocrService)
 *       ─► structure-aware ~220-word chunks with headings (rag/chunker)
 *       ─► contextual note per chunk (rag/contextualizer)
 *       ─► multilingual e5 embeddings (embeddingService)
 *       ─► knowledge tree + RAPTOR-style summary nodes (documentUnderstandingService)
 *   Every build gets a new buildId and is swapped in only when it succeeds, so
 *   students keep using the previous index while a book is re-processed.
 *
 * Answering:
 *   question ─► router (detail / overview / mixed)
 *            ─► hybrid search: Atlas vector + BM25 fused by rank (rag/hybridSearch)
 *            ─► cross-encoder rerank (rag/reranker)
 *            ─► grounded LLM answer with page citations
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { bucket } = require('../config/firebase');
const Book = require('../models/Book');
const BookKnowledge = require('../models/BookKnowledge');
const BookChunk = require('../models/BookChunk');
const BookPage = require('../models/BookPage');
const { extractPdfPages } = require('./pdfService');
const { generateText } = require('./groqService');
const { embedQuery, embedPassages, warmUpEmbeddings, EMBEDDING_MODEL, LOCAL_MODELS_ENABLED } = require('./embeddingService');
const {
  detectDocumentProfile,
  refineDocumentProfile,
  buildKnowledgeTree,
  findNodeById,
  cleanText: cleanDocText
} = require('./documentUnderstandingService');
const { cleanText, wordCount, tidyTutorMarkdown } = require('./rag/textUtils');
const { chunkPages } = require('./rag/chunker');
const { contextualizeChunks } = require('./rag/contextualizer');
const { ensureSearchIndexes, getSearchIndexStatus } = require('./rag/searchIndexes');
const { hybridSearch, bm25Rank } = require('./rag/hybridSearch');
const { rerank, warmUpReranker } = require('./rag/reranker');
const { routeQuery, inferAction } = require('./rag/queryRouter');

const PIPELINE_VERSION = 2;
const CHUNK_BATCH_SIZE = 4;           // chunks per partial summary (summary action)
const EMBED_BATCH_SIZE = 16;
const RERANK_CANDIDATES = Number(process.env.RAG_RERANK_CANDIDATES) || 16;
const INSERT_BATCH_SIZE = 200;
const LEASE_MS = 3 * 60 * 1000;        // renewed every minute by a heartbeat
const HEARTBEAT_MS = 60 * 1000;
const LEGACY_BUILD_ID = 'legacy';
const ENABLE_KNOWLEDGE_TREE = String(process.env.ENABLE_KNOWLEDGE_TREE || '').toLowerCase() === 'true';
const AUTO_UPGRADE = String(process.env.RAG_AUTO_UPGRADE || 'true').toLowerCase() !== 'false';
const ACTIVE_STATUSES = new Set(['pending', 'extracting_text', 'chunking', 'embedding', 'indexing']);
const NOT_FOUND_REPLY = 'This information is not available in the uploaded notes.';

const queue = [];
let running = false;
const inFlight = new Set();

// ─────────────────────────────────────────────────────────────────────────────
// File loading
// ─────────────────────────────────────────────────────────────────────────────

function storagePathFromUrl(fileUrl) {
  if (!fileUrl) return '';

  const storagePrefix = `https://storage.googleapis.com/${bucket.name}/`;
  const fbPrefix = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/`;
  const gsPrefix = `gs://${bucket.name}/`;

  if (fileUrl.startsWith(storagePrefix)) {
    return fileUrl.slice(storagePrefix.length);
  }
  if (fileUrl.startsWith(fbPrefix)) {
    return decodeURIComponent(fileUrl.slice(fbPrefix.length).split('?')[0]);
  }
  if (fileUrl.startsWith(gsPrefix)) {
    return fileUrl.slice(gsPrefix.length);
  }
  return '';
}

async function loadFileBuffer(fileUrl) {
  if (!fileUrl) {
    throw new Error('Missing file URL');
  }

  if (fileUrl.startsWith('/uploads/')) {
    const uploadsRoot = path.resolve(__dirname, '..', 'uploads');
    const relativePath = fileUrl.replace(/^\/uploads\//, '');
    const filePath = path.resolve(uploadsRoot, relativePath);
    if (!filePath.startsWith(uploadsRoot + path.sep) || !fs.existsSync(filePath)) {
      throw new Error('Local PDF file not found');
    }
    return fs.readFileSync(filePath);
  }

  const storagePath = storagePathFromUrl(fileUrl);
  if (!storagePath) {
    throw new Error('Unsupported file URL');
  }

  const file = bucket.file(storagePath);
  const [exists] = await file.exists();
  if (!exists) {
    throw new Error('PDF file not found in Firebase Storage');
  }
  const [buffer] = await file.download();
  return buffer;
}

// ─────────────────────────────────────────────────────────────────────────────
// Small helpers
// ─────────────────────────────────────────────────────────────────────────────

function toObjectId(value) {
  if (!value) return null;
  if (value instanceof mongoose.Types.ObjectId) return value;
  return mongoose.Types.ObjectId.isValid(value) ? new mongoose.Types.ObjectId(String(value)) : null;
}

function normalizeChunkText(text) {
  return cleanText(text).toLowerCase();
}

function normalizeStatus(status) {
  if (!status) return 'not_started';
  return status;
}

function pageList(chunk) {
  if (Array.isArray(chunk.pageNumbers) && chunk.pageNumbers.length) return chunk.pageNumbers;
  const start = Number(chunk.pageStart);
  const end = Number(chunk.pageEnd);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return [];
  const pages = [];
  for (let page = start; page <= end; page += 1) pages.push(page);
  return pages;
}

function uniqueSortedPages(chunks = []) {
  return Array.from(new Set(
    chunks.flatMap(pageList).filter((page) => Number.isFinite(page) && page > 0)
  )).sort((a, b) => a - b);
}

function formatSourceList(chunks = []) {
  // Summary nodes span whole chapters; citing every page of the range is noise.
  const passages = chunks.filter((chunk) => chunk.kind !== 'summary');
  const pages = passages.length
    ? uniqueSortedPages(passages)
    : uniqueSortedPages(chunks.map((chunk) => ({ pageNumbers: [Number(chunk.pageStart) || 1] })));
  return pages.map((pageNumber) => ({ pageNumber, label: `Page ${pageNumber}` }));
}

function dedupeChunksByText(chunks = []) {
  const seen = new Set();
  const deduped = [];
  for (const chunk of chunks) {
    const key = `${chunk.kind || 'chunk'}:${Number(chunk.pageStart || chunk.pageNumber || 0)}:${normalizeChunkText(chunk.text || '').slice(0, 240)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(chunk);
  }
  return deduped;
}

function sortChunksByPageAndIndex(chunks = []) {
  return [...chunks].sort((a, b) => {
    const aPage = Number(a.pageStart || a.pageNumbers?.[0] || a.pageNumber || 0);
    const bPage = Number(b.pageStart || b.pageNumbers?.[0] || b.pageNumber || 0);
    if (aPage !== bPage) return aPage - bPage;
    return Number(a.chunkIndex || 0) - Number(b.chunkIndex || 0);
  });
}

function stripTrailingSources(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  const idx = raw.search(/\n\s*sources\s*:/i);
  return tidyTutorMarkdown(idx === -1 ? raw : raw.slice(0, idx).trim());
}


function pageLabel(chunk) {
  const pages = pageList(chunk);
  if (!pages.length) return 'Page ?';
  if (pages.length === 1) return `Page ${pages[0]}`;
  const contiguous = pages[pages.length - 1] - pages[0] === pages.length - 1;
  return contiguous ? `Pages ${pages[0]}-${pages[pages.length - 1]}` : `Pages ${pages.join(', ')}`;
}

async function upsertPageRecords({ bookId, chapterId, pages }) {
  const ops = [];
  for (const page of pages || []) {
    const extractedText = String(page.text || '').trim();
    const processingStatus = page.status || (extractedText ? 'completed' : 'empty');
    ops.push({
      updateOne: {
        filter: {
          bookId,
          chapterId: chapterId || null,
          pageNumber: Number(page.pageNumber)
        },
        update: {
          $set: {
            bookId,
            chapterId: chapterId || null,
            pageNumber: Number(page.pageNumber),
            extractedText,
            processingStatus,
            wordCount: wordCount(extractedText),
            extractionMethod: page.extractionMethod || 'pdf-parse',
            ocrConfidence: page.ocrConfidence ?? null,
            errorMessage: page.errorMessage || ''
          }
        },
        upsert: true
      }
    });
  }
  if (ops.length > 0) {
    await BookPage.bulkWrite(ops, { ordered: false });
  }
}

/** Embed texts in batches; a failing batch is retried one by one so one bad chunk can't sink 15 good ones. */
async function embedAll(texts) {
  const vectors = new Array(texts.length).fill(null);
  let failed = 0;
  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
    try {
      const out = await embedPassages(batch);
      out.forEach((vector, j) => { vectors[i + j] = vector; });
    } catch (batchErr) {
      for (let j = 0; j < batch.length; j += 1) {
        try {
          const [vector] = await embedPassages([batch[j]]);
          vectors[i + j] = vector;
        } catch (err) {
          failed += 1;
          console.warn('[bookRagService] chunk embedding failed:', err.message);
        }
      }
    }
  }
  return { vectors, failed };
}

async function insertInBatches(docs) {
  for (let i = 0; i < docs.length; i += INSERT_BATCH_SIZE) {
    await BookChunk.insertMany(docs.slice(i, i + INSERT_BATCH_SIZE), { ordered: false });
  }
}

/** Walk a knowledge-tree node and produce RAPTOR-style summary passages. */
function summaryPassagesFromTree(node, depth = 1, out = []) {
  if (!node) return out;
  const summary = cleanText(node.summary || node.detailedNotes || '');
  const keyPoints = (node.keyPoints || []).map(cleanText).filter(Boolean);
  const definitions = (node.definitions || []).map(cleanText).filter(Boolean);
  if (summary || keyPoints.length) {
    const start = Number(node.pageRange?.start) || 1;
    const end = Math.max(start, Number(node.pageRange?.end) || start);
    const text = [
      cleanText(node.title || ''),
      summary,
      keyPoints.length ? `Key points: ${keyPoints.join('; ')}` : '',
      definitions.length ? `Definitions: ${definitions.join('; ')}` : ''
    ].filter(Boolean).join('\n');
    out.push({
      nodeId: String(node.nodeId || ''),
      nodeType: String(node.nodeType || ''),
      nodeTitle: cleanText(node.title || ''),
      level: depth,
      pageStart: start,
      pageEnd: end,
      text
    });
  }
  // Leaf bullet nodes are too small to be useful summaries.
  if (depth < 3) {
    for (const child of node.children || []) summaryPassagesFromTree(child, depth + 1, out);
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// Indexing
// ─────────────────────────────────────────────────────────────────────────────

function createProgress(knowledgeId) {
  let lastWrite = 0;
  return async (fields, { force = false } = {}) => {
    const now = Date.now();
    if (!force && now - lastWrite < 3000) return;
    lastWrite = now;
    await BookKnowledge.updateOne(
      { _id: knowledgeId },
      { $set: { ...fields, updatedAt: new Date(), lockedUntil: new Date(now + LEASE_MS) } }
    ).catch(() => {});
  };
}

async function processChapterDocument({ book, chapter, draft, buildId, progress }) {
  const chapterLabel = chapter.title || 'chapter';
  await progress({ status: 'extracting_text', message: `Reading ${chapterLabel}` }, { force: true });

  const buffer = await loadFileBuffer(chapter.fileUrl);
  const pages = await extractPdfPages(buffer, {
    onPage: (page, total) => progress({
      status: 'extracting_text',
      message: `Reading ${chapterLabel}: page ${page.pageNumber}/${total}${page.extractionMethod.startsWith('ocr') ? ' (OCR)' : ''}`
    })
  });

  await upsertPageRecords({ bookId: book._id, chapterId: chapter._id, pages });

  const usablePages = pages.filter((page) => cleanText(page.text));
  draft.totalPages += pages.length;
  draft.extractedPages += usablePages.length;
  draft.emptyPages += pages.length - usablePages.length;
  draft.ocrPages += pages.filter((page) => String(page.extractionMethod).startsWith('ocr')).length;
  draft.failedPages += pages.filter((page) => page.status === 'failed').length;
  draft.pageCounts.set(String(chapter._id), pages.length);
  const pageError = pages.find((page) => page.errorMessage)?.errorMessage;
  if (pageError) draft.warnings.push(`${chapterLabel}: ${pageError}`);

  // 1. Chunk
  await progress({ status: 'chunking', message: `Splitting ${chapterLabel} into passages` }, { force: true });
  const chunks = chunkPages(usablePages);
  if (!chunks.length) {
    draft.warnings.push(`${chapterLabel}: no readable text found`);
    return;
  }

  // 2. Contextualise
  const chapterText = usablePages.map((page) => page.text).join('\n');
  const contextResult = await contextualizeChunks({
    bookTitle: book.title,
    chapterTitle: chapter.title,
    chapterText,
    chunks,
    onProgress: (done, total) => progress({ status: 'chunking', message: `Adding context to ${chapterLabel}: ${done}/${total}` })
  });
  draft.contextualizedChunks += contextResult.llmContexts;

  // 3. Embed
  await progress({ status: 'embedding', message: `Embedding ${chapterLabel} (${chunks.length} passages)` }, { force: true });
  const { vectors, failed } = await embedAll(chunks.map((chunk) => `${chunk.context}\n${chunk.text}`));
  draft.failedChunks += failed;

  const chunkDocs = [];
  chunks.forEach((chunk, i) => {
    if (!vectors[i]) return;
    chunkDocs.push({
      _id: new mongoose.Types.ObjectId(),
      bookId: book._id,
      chapterId: chapter._id,
      kind: 'chunk',
      buildId,
      embeddingModel: EMBEDDING_MODEL,
      chunkIndex: chunk.chunkIndex,
      pageNumbers: chunk.pageNumbers,
      pageStart: chunk.pageStart,
      pageEnd: chunk.pageEnd,
      heading: chunk.heading || '',
      context: chunk.context || '',
      searchText: `${chunk.context || ''}\n${chunk.text}`,
      text: chunk.text,
      embedding: vectors[i],
      tokenCount: wordCount(chunk.text)
    });
  });
  if (!chunkDocs.length) {
    throw new Error(`Could not embed any passage of ${chapterLabel}`);
  }
  await insertInBatches(chunkDocs);
  draft.totalChunks += chunkDocs.length;

  // 4. Knowledge tree + RAPTOR summary nodes
  if (!ENABLE_KNOWLEDGE_TREE) return;
  try {
    await progress({ status: 'indexing', message: `Building the mind map for ${chapterLabel}` }, { force: true });
    const treePages = usablePages.map((page) => ({ ...page, text: cleanText(page.text) }));
    const chapterProfile = detectDocumentProfile({ pages: treePages, chapters: book.chapters || [], title: chapter.title });
    const refinedProfile = await refineDocumentProfile({
      pages: treePages,
      chapters: book.chapters || [],
      title: chapter.title,
      heuristic: chapterProfile
    });
    const documentType = refinedProfile.type || chapterProfile.type || 'unknown';
    const treeMode = (book.chapters || []).length > 1 || refinedProfile.type === 'textbook' ? 'chapter' : 'semantic';
    const treeResult = await buildKnowledgeTree({
      book,
      chapter,
      pages: treePages,
      chunks: chunkDocs,
      documentType,
      mode: treeMode
    });
    draft.tree.children.push(treeResult.treeNode);
    draft.nodes.push(...treeResult.flatNodes);
    draft.chapters.push(treeResult.legacyChapter);
    draft.bookSummary = cleanDocText([draft.bookSummary, treeResult.treeNode.summary || ''].filter(Boolean).join(' '));
    draft.bookKeyPoints = Array.from(new Set([...draft.bookKeyPoints, ...(treeResult.treeNode.keyPoints || [])])).slice(0, 12);
    draft.documentType = documentType;

    const summaries = summaryPassagesFromTree(treeResult.treeNode);
    if (summaries.length) {
      const { vectors: summaryVectors } = await embedAll(summaries.map((s) => s.text));
      const summaryDocs = summaries
        .map((summary, i) => summaryVectors[i] && {
          bookId: book._id,
          chapterId: chapter._id,
          kind: 'summary',
          level: summary.level,
          nodeId: summary.nodeId,
          nodeType: summary.nodeType,
          nodeTitle: summary.nodeTitle,
          buildId,
          embeddingModel: EMBEDDING_MODEL,
          chunkIndex: i + 1,
          pageNumbers: [],
          pageStart: summary.pageStart,
          pageEnd: summary.pageEnd,
          heading: summary.nodeTitle,
          context: `${book.title} › ${chapter.title} › summary`,
          searchText: summary.text,
          text: summary.text,
          embedding: summaryVectors[i],
          tokenCount: wordCount(summary.text)
        })
        .filter(Boolean);
      await insertInBatches(summaryDocs);
      draft.summaryNodes += summaryDocs.length;
    }
  } catch (treeErr) {
    console.error('[bookRagService] Tree generation error:', treeErr.message);
    draft.warnings.push(`Mind map for ${chapterLabel} failed: ${treeErr.message}`);
  }
}

/** Atomically claim a book so two server instances never index it at once. */
async function claimBook(bookId) {
  const now = new Date();
  return BookKnowledge.findOneAndUpdate(
    {
      bookId,
      $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }, { lockedUntil: { $exists: false } }]
    },
    {
      $set: {
        status: 'extracting_text',
        message: 'Starting',
        startedAt: now,
        failedAt: null,
        lockedUntil: new Date(now.getTime() + LEASE_MS),
        updatedAt: now
      },
      $inc: { processingAttempts: 1 }
    },
    { new: true }
  );
}

async function processBookKnowledge(bookId) {
  const lockKey = String(bookId);
  if (inFlight.has(lockKey)) return null;
  inFlight.add(lockKey);

  const bookObjectId = toObjectId(bookId);
  const buildId = new mongoose.Types.ObjectId().toString();
  let knowledge = null;
  let heartbeat = null;

  try {
    const book = await Book.findById(bookObjectId).lean();
    if (!book) {
      throw new Error('Book not found');
    }

    await BookKnowledge.updateOne(
      { bookId: book._id },
      { $setOnInsert: { bookId: book._id, status: 'pending', version: 1 } },
      { upsert: true }
    );
    knowledge = await claimBook(book._id);
    if (!knowledge) {
      // Another instance holds the lease (or a crashed one did): try again once it expires.
      const holder = await BookKnowledge.findOne({ bookId: book._id }, { lockedUntil: 1 }).lean().catch(() => null);
      const waitMs = Math.max(5000, new Date(holder?.lockedUntil || Date.now()).getTime() - Date.now() + 5000);
      const retry = setTimeout(() => { void queueBookKnowledge(book._id, { force: true }); }, waitMs);
      if (typeof retry.unref === 'function') retry.unref();
      return null;
    }
    const progress = createProgress(knowledge._id);
    heartbeat = setInterval(() => {
      BookKnowledge.updateOne(
        { _id: knowledge._id },
        { $set: { lockedUntil: new Date(Date.now() + LEASE_MS) } }
      ).catch(() => {});
    }, HEARTBEAT_MS);
    if (typeof heartbeat.unref === 'function') heartbeat.unref();

    const chapters = [...(book.chapters || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
    if (chapters.length === 0) {
      throw new Error('No chapter PDFs found for this book');
    }

    const draft = {
      totalPages: 0,
      extractedPages: 0,
      emptyPages: 0,
      ocrPages: 0,
      failedPages: 0,
      totalChunks: 0,
      failedChunks: 0,
      contextualizedChunks: 0,
      summaryNodes: 0,
      pageCounts: new Map(),
      warnings: [],
      tree: { nodeId: `book-${book._id}`, nodeType: 'book', title: book.title, documentType: 'unknown', children: [] },
      nodes: [],
      chapters: [],
      bookSummary: '',
      bookKeyPoints: [],
      documentType: 'unknown'
    };

    for (const chapter of chapters) {
      await processChapterDocument({ book, chapter, draft, buildId, progress });
    }

    if (draft.totalChunks === 0) {
      throw new Error(draft.warnings[0] || 'No readable text found in this book (is it a scanned PDF with OCR disabled?)');
    }

    // Swap the new build in, then remove everything older.
    draft.tree.documentType = draft.documentType;
    const completedAt = new Date();
    await BookKnowledge.updateOne(
      { _id: knowledge._id },
      {
        $set: {
          status: 'completed',
          message: draft.warnings.length ? `Ready with ${draft.warnings.length} warning(s)` : 'Knowledge base ready',
          activeBuildId: buildId,
          pipelineVersion: PIPELINE_VERSION,
          embeddingModel: EMBEDDING_MODEL,
          version: PIPELINE_VERSION,
          totalPages: draft.totalPages,
          sourcePages: draft.totalPages,
          extractedPages: draft.extractedPages,
          emptyPages: draft.emptyPages,
          ocrPages: draft.ocrPages,
          failedPages: draft.failedPages,
          totalChunks: draft.totalChunks,
          embeddedChunks: draft.totalChunks,
          failedChunks: draft.failedChunks,
          contextualizedChunks: draft.contextualizedChunks,
          summaryNodes: draft.summaryNodes,
          lastProcessingError: draft.warnings.slice(0, 3).join(' | '),
          vectorIndexStatus: 'ready',
          documentType: draft.documentType,
          tree: ENABLE_KNOWLEDGE_TREE ? draft.tree : null,
          nodes: draft.nodes,
          chapters: draft.chapters,
          bookSummary: draft.bookSummary,
          bookKeyPoints: draft.bookKeyPoints,
          completedAt,
          updatedAt: completedAt,
          lockedUntil: null,
          queuedAt: null,
          processingAttempts: 0
        }
      }
    );

    const chapterIds = chapters.map((chapter) => chapter._id);
    await Promise.all([
      BookChunk.deleteMany({ bookId: book._id, buildId: { $ne: buildId } }),
      BookPage.deleteMany({ bookId: book._id, chapterId: { $nin: chapterIds } }),
      ...chapters.map((chapter) => Book.updateOne(
        { _id: book._id, 'chapters._id': chapter._id },
        { $set: { 'chapters.$.pageCount': draft.pageCounts.get(String(chapter._id)) || 0 } }
      ))
    ]);

    return BookKnowledge.findById(knowledge._id).lean();
  } catch (err) {
    // Throw away the partial build; keep serving the previous one if there is one.
    await BookChunk.deleteMany({ bookId: bookObjectId, buildId }).catch(() => {});
    const current = await BookKnowledge.findOne({ bookId: bookObjectId }).lean().catch(() => null);
    const stillServing = Boolean(current?.activeBuildId)
      && await BookChunk.exists({ bookId: bookObjectId, buildId: current.activeBuildId }).catch(() => false);
    await BookKnowledge.findOneAndUpdate(
      { bookId: bookObjectId },
      {
        $set: {
          status: stillServing ? 'completed' : 'failed',
          message: stillServing
            ? 'Re-processing failed; still serving the previous version'
            : (err.message || 'Failed to process book'),
          lastProcessingError: err.message || 'Failed to process book',
          vectorIndexStatus: stillServing ? 'ready' : 'failed',
          failedAt: new Date(),
          updatedAt: new Date(),
          lockedUntil: null,
          queuedAt: null
        }
      },
      { upsert: true }
    ).catch(() => {});
    throw err;
  } finally {
    clearInterval(heartbeat);
    inFlight.delete(lockKey);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Durable queue
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Queue a book for (re)processing. The request is persisted (queuedAt) so a
 * server restart resumes it instead of leaving the book stuck forever.
 */
async function queueBookKnowledge(bookId, { force = false } = {}) {
  const id = String(bookId);
  if (!mongoose.Types.ObjectId.isValid(id)) return null;
  const existing = await BookKnowledge.findOne({ bookId: id }).lean().catch(() => null);
  const alreadyQueued = inFlight.has(id) || queue.some((item) => item.id === id);
  if (alreadyQueued) return existing;
  if (!force && existing?.status === 'completed' && (existing.pipelineVersion || 1) >= PIPELINE_VERSION) {
    return existing;
  }
  if (!LOCAL_MODELS_ENABLED) {
    // Indexing needs the embedding model; refuse cleanly instead of OOM-killing a small host.
    if (existing?.status === 'completed') return existing;
    const message = 'AI indexing is unavailable on this server (RAG_LOCAL_MODELS=false)';
    await BookKnowledge.updateOne(
      { bookId: toObjectId(id) },
      { $set: { status: 'failed', message, lastProcessingError: message, queuedAt: null }, $setOnInsert: { bookId: toObjectId(id) } },
      { upsert: true }
    ).catch(() => {});
    return { ...(existing || { bookId: id }), status: 'failed', message };
  }
  // The reader polls /knowledge; don't re-run a book that just failed on every poll.
  const RETRY_COOLDOWN_MS = 30 * 60 * 1000;
  if (!force && existing?.status === 'failed' && existing.failedAt
    && Date.now() - new Date(existing.failedAt).getTime() < RETRY_COOLDOWN_MS) {
    return existing;
  }

  await BookKnowledge.updateOne(
    { bookId: toObjectId(id) },
    {
      $set: {
        queuedAt: new Date(),
        ...(existing && !ACTIVE_STATUSES.has(existing.status) && existing.status !== 'completed'
          ? { status: 'pending', message: 'Queued for processing' }
          : {})
      },
      $setOnInsert: { bookId: toObjectId(id), status: 'pending', message: 'Queued for processing' }
    },
    { upsert: true }
  ).catch(() => {});

  queue.push({ id, force });
  if (!running) {
    void drainQueue();
  }
  return existing || null;
}

async function drainQueue() {
  if (running) return;
  running = true;
  try {
    while (queue.length > 0) {
      const job = queue.shift();
      if (!job) continue;
      try {
        await processBookKnowledge(job.id);
      } catch (err) {
        console.error('[bookRagService] processing failed:', err.message);
      }
    }
  } finally {
    running = false;
  }
}

/** Tag pre-v2 chunks with a build id so retrieval can always filter by build. */
async function migrateLegacyIndex() {
  const tagged = await BookChunk.updateMany(
    { $or: [{ buildId: { $exists: false } }, { buildId: '' }] },
    { $set: { buildId: LEGACY_BUILD_ID, kind: 'chunk' } }
  );
  const books = await BookChunk.distinct('bookId', { buildId: LEGACY_BUILD_ID });
  if (books.length) {
    await BookKnowledge.updateMany(
      { bookId: { $in: books }, $or: [{ activeBuildId: { $exists: false } }, { activeBuildId: '' }] },
      { $set: { activeBuildId: LEGACY_BUILD_ID } }
    );
  }
  if (tagged.modifiedCount) {
    console.log(`[bookRagService] tagged ${tagged.modifiedCount} legacy chunks`);
  }
}

/** Delete everything the RAG pipeline stored for a book. */
async function deleteBookKnowledge(bookId) {
  const id = toObjectId(bookId);
  if (!id) return;
  queue.splice(0, queue.length, ...queue.filter((job) => job.id !== String(id)));
  await Promise.all([
    BookChunk.deleteMany({ bookId: id }),
    BookPage.deleteMany({ bookId: id }),
    BookKnowledge.deleteOne({ bookId: id })
  ]);
}

/** Books deleted before deleteBookKnowledge existed left their index behind. */
async function removeOrphanedKnowledge() {
  const [knowledgeBooks, chunkBooks] = await Promise.all([
    BookKnowledge.distinct('bookId'),
    BookChunk.distinct('bookId')
  ]);
  const candidates = Array.from(new Set([...knowledgeBooks, ...chunkBooks].map(String)));
  if (!candidates.length) return;
  const existing = new Set((await Book.find({ _id: { $in: candidates } }, { _id: 1 }).lean()).map((b) => String(b._id)));
  const orphans = candidates.filter((id) => !existing.has(id));
  for (const id of orphans) await deleteBookKnowledge(id);
  if (orphans.length) console.log(`[bookRagService] removed RAG data of ${orphans.length} deleted book(s)`);
}

/**
 * Called once after MongoDB connects:
 *  - migrates legacy chunks,
 *  - creates Atlas search indexes,
 *  - resumes jobs interrupted by a restart,
 *  - re-indexes books built by an older pipeline version (RAG_AUTO_UPGRADE),
 *  - warms up the local models.
 */
async function startRagBackgroundServices() {
  try {
    await removeOrphanedKnowledge();
    await migrateLegacyIndex();
  } catch (err) {
    console.warn('[bookRagService] legacy migration failed:', err.message);
  }
  void ensureSearchIndexes(BookChunk.collection);

  try {
    const interrupted = await BookKnowledge.find(
      { $or: [{ status: { $in: [...ACTIVE_STATUSES] } }, { queuedAt: { $ne: null } }] },
      { bookId: 1 }
    ).lean();
    const outdated = AUTO_UPGRADE
      ? await BookKnowledge.find(
        { status: 'completed', $or: [{ pipelineVersion: { $lt: PIPELINE_VERSION } }, { pipelineVersion: { $exists: false } }] },
        { bookId: 1 }
      ).lean()
      : [];
    const ids = Array.from(new Set([...interrupted, ...outdated].map((k) => String(k.bookId))));
    for (const id of ids) {
      if (!queue.some((job) => job.id === id)) queue.push({ id, force: true });
    }
    if (queue.length) {
      console.log(`[bookRagService] resuming ${interrupted.length} interrupted and ${outdated.length} outdated book index job(s)`);
      void drainQueue();
    }
  } catch (err) {
    console.warn('[bookRagService] could not resume queued jobs:', err.message);
  }

  void warmUpEmbeddings().then(() => warmUpReranker());
}

async function getOrCreateBookKnowledge(bookId) {
  const knowledge = await BookKnowledge.findOne({ bookId }).lean();
  if (knowledge) return knowledge;
  await queueBookKnowledge(bookId);
  return {
    bookId,
    status: 'pending',
    message: 'Processing has been queued',
    chapters: []
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Retrieval
// ─────────────────────────────────────────────────────────────────────────────

async function retrievePageChunks({ bookId, chapterId, pageNumber, question, limit }) {
  const filter = { bookId, pageNumber };
  if (chapterId) filter.chapterId = toObjectId(chapterId) || chapterId;
  const pageDoc = await BookPage.findOne(filter).lean().catch(() => null);
  if (!pageDoc?.extractedText) return [];
  const pageChunks = chunkPages([{ pageNumber, text: pageDoc.extractedText }], { targetWords: 260, maxWords: 360 })
    .map((chunk) => ({ ...chunk, _id: `page-${pageNumber}-${chunk.chunkIndex}`, kind: 'chunk' }));
  if (pageChunks.length <= limit) return pageChunks;
  // More passages than we can send: keep the ones that match the question best.
  const ranked = bm25Rank(question || '', pageChunks);
  const picked = (ranked.length ? ranked : pageChunks).slice(0, limit);
  return sortChunksByPageAndIndex(picked);
}

async function retrieveRelevantChunks({ bookId, chapterId, topicId, nodeId, pageNumber, question, scope = 'book', route: givenRoute }) {
  const route = givenRoute || routeQuery({ question, scope });
  const resolvedBookId = toObjectId(bookId) || bookId;
  const numericPage = Number(pageNumber);
  const requestedPage = Number.isFinite(numericPage) && numericPage > 0 ? numericPage : null;

  if (scope === 'page' && requestedPage) {
    return retrievePageChunks({ bookId: resolvedBookId, chapterId, pageNumber: requestedPage, question, limit: route.finalK });
  }

  const knowledge = await BookKnowledge.findOne(
    { bookId: resolvedBookId },
    { tree: 1, chapters: 1, activeBuildId: 1, summaryNodes: 1 }
  ).lean().catch(() => null);
  if (!knowledge?.activeBuildId) return [];

  const chapterNode = knowledge?.tree?.children?.find((item) => String(item.chapterId || '') === String(chapterId) || String(item.nodeId || '').endsWith(String(chapterId)))
    || knowledge?.chapters?.find((item) => String(item.chapterId) === String(chapterId))
    || null;
  const selectedTopicId = scope === 'node' ? nodeId : topicId;
  const topicNode = selectedTopicId
    ? findNodeById(chapterNode, selectedTopicId)
      || chapterNode?.topics?.find((item) => String(item.topicId) === String(selectedTopicId))
      || null
    : null;
  const narrowScope = scope === 'chapter' || scope === 'topic' || scope === 'node';
  const selectedRange = narrowScope ? (topicNode?.pageRange || (scope === 'chapter' ? null : chapterNode?.pageRange) || null) : null;

  const searchScope = {
    bookId: resolvedBookId,
    chapterId: narrowScope ? chapterId : null,
    buildId: knowledge.activeBuildId,
    pageRange: selectedRange
  };
  const queryText = cleanText(question || '');
  const queryVector = queryText ? await embedQuery(queryText).catch(() => null) : null;
  const hasSummaries = Number(knowledge.summaryNodes || 0) > 0;

  // Overview requests with no specific question ("summarise this chapter"):
  // take the summary nodes for the scope directly, in reading order.
  if (route.action === 'summary' && hasSummaries && scope !== 'node' && scope !== 'topic') {
    const chapterWide = narrowScope && chapterId;
    // Chapter: the chapter node + its topics. Book: one node per chapter.
    const filter = { bookId: resolvedBookId, buildId: knowledge.activeBuildId, kind: 'summary', level: chapterWide ? { $lte: 2 } : 1 };
    if (chapterWide) filter.chapterId = toObjectId(chapterId);
    const summaries = await BookChunk.find(filter, { embedding: 0, searchText: 0 })
      .sort({ level: 1, pageStart: 1 })
      .limit(chapterWide ? route.finalK : 12)
      .lean();
    if (summaries.length) return summaries;
  }

  const wantSummaries = hasSummaries && route.granularity !== 'detail';
  const [detailCandidates, summaryCandidates] = await Promise.all([
    hybridSearch(BookChunk, { scope: { ...searchScope, kind: 'chunk' }, queryText, queryVector, limit: route.candidateK }),
    wantSummaries
      ? hybridSearch(BookChunk, { scope: { ...searchScope, kind: 'summary', pageRange: null }, queryText, queryVector, limit: 8 })
      : Promise.resolve([])
  ]);

  const summaryQuota = !wantSummaries ? 0 : route.granularity === 'overview' ? 3 : 2;
  const [{ chunks: topDetail }, { chunks: topSummaries }] = await Promise.all([
    rerank(queryText, dedupeChunksByText(detailCandidates).slice(0, RERANK_CANDIDATES), { topK: route.finalK - Math.min(summaryQuota, summaryCandidates.length) }),
    rerank(queryText, summaryCandidates, { topK: summaryQuota })
  ]);

  return [...topSummaries, ...sortChunksByPageAndIndex(topDetail)];
}

// ─────────────────────────────────────────────────────────────────────────────
// Answering
// ─────────────────────────────────────────────────────────────────────────────

function contextBlock(chunk) {
  if (chunk.kind === 'summary') {
    return `[Summary of "${chunk.nodeTitle || chunk.heading || 'section'}" (pp. ${chunk.pageStart}-${chunk.pageEnd})]\n${chunk.text}`;
  }
  const heading = chunk.heading ? ` — ${chunk.heading}` : '';
  return `[${pageLabel(chunk)}${heading}]\n${chunk.text}`;
}

async function renderTutorResponse({ action, question, chunks, contextLabel, focusText = '', focusLabel = '', focusPageNumber = null }) {
  const contextPieces = [
    focusText
      ? `[Highlighted passage${focusLabel ? `: ${focusLabel}` : ''}${focusPageNumber ? ` (Page ${focusPageNumber})` : ''}]\n${focusText}`
      : '',
    ...chunks.map(contextBlock)
  ].filter(Boolean);
  const contextText = contextPieces.join('\n\n');

  if (!contextText) {
    return {
      reply: NOT_FOUND_REPLY,
      sources: []
    };
  }

  const sourceItems = [
    ...(focusPageNumber ? [{ pageNumber: focusPageNumber, label: `Page ${focusPageNumber}` }] : []),
    ...formatSourceList(chunks)
  ];
  const uniqueSourceItems = Array.from(new Map(sourceItems.map((item) => [item.label, item])).values());
  const totalWords = wordCount(contextText);
  const isWeakContext = uniqueSourceItems.length === 0 || totalWords < 45 || (chunks.length < 1 && !focusText);
  const confidenceLine = isWeakContext
    ? 'I found limited information in the uploaded notes, so this answer may be incomplete.'
    : '';
  const instructionMap = {
    summary: 'Write a student-friendly summary in markdown. Use the exact sections requested and keep the output focused.',
    notes: 'List the most important points only. Do not add an overview, introduction or other sections beyond the structure requested.',
    quiz: 'Generate a structured quiz in markdown with one question at a time, options A-D, the correct answer, and a short explanation.',
    simple: 'Explain the concept in beginner-friendly language using markdown headings and short bullets where useful.',
    compare: 'Compare the ideas using compact markdown bullets or a table.',
    definition: 'Give concise definitions with important distinctions and examples if available.',
    answer: 'Answer the question directly and clearly using markdown.'
  };
  const instruction = instructionMap[action] || instructionMap.answer;
  const systemInstruction = [
    'You are an AI tutor.',
    'Answer only using the provided PDF context.',
    'Do not use outside knowledge.',
    `If the answer is not found in the provided context, say exactly: ${NOT_FOUND_REPLY}`,
    'Reply in the same language the student used (Bangla question → Bangla answer), keeping technical terms from the notes.',
    'Always include page references inline, but do not add a separate Sources section.',
    'Keep the response student-friendly and concise.',
    'For summaries, use bullet points.',
    'For quizzes, format each question clearly with options A-D, the correct answer, and a short explanation.',
    'If the context is weak or very short, mention that the answer may be incomplete.'
  ].join(' ');

  if (action === 'summary') {
    const title = /current page/i.test(contextLabel || '')
      ? 'Page Summary'
      : /chapter/i.test(contextLabel || '')
        ? 'Chapter Summary'
        : 'Book Summary';
    const summarySections = [
      '## Quick Summary',
      '## Key Points',
      '## Important Terms',
      '## Student-Friendly Explanation'
    ];
    // Summary nodes are already condensed, and a highlighted passage is short:
    // one call is enough. Raw passages go through map-reduce.
    const singlePass = Boolean(focusText) || chunks.every((chunk) => chunk.kind === 'summary') || totalWords < 1800;
    if (singlePass) {
      const { text } = await generateText({
        prompt: [
          `Create a ${title}.`,
          focusText ? 'Use only the highlighted passage.' : 'Use only the context below.',
          'Structure the answer with these sections in markdown:',
          ...summarySections,
          'Do not include a Sources section. Do not add a title above the first section.',
          'Cite pages inline in plain parentheses, e.g. "(p. 4)" or "(pp. 4-6)".',
          contextText
        ].join('\n\n'),
        systemInstruction,
        temperature: 0.2
      });
      const reply = stripTrailingSources(String(text || '').trim()) || NOT_FOUND_REPLY;
      return {
        reply: [confidenceLine, reply].filter(Boolean).join('\n\n'),
        sources: uniqueSourceItems
      };
    }
    const batches = [];
    for (let i = 0; i < chunks.length; i += CHUNK_BATCH_SIZE) {
      batches.push(chunks.slice(i, i + CHUNK_BATCH_SIZE));
    }
    const partials = await Promise.all(batches.map(async (batch) => {
      const { text } = await generateText({
        prompt: [
          `Create a partial ${title} for the batch below.`,
          'Use markdown headings and bullet points.',
          'Use only the batch content below.',
          'Do not include a Sources section.',
          batch.map(contextBlock).join('\n\n')
        ].join('\n\n'),
        systemInstruction,
        temperature: 0.2
      });
      return String(text || '').trim();
    }));
    const summaries = partials.filter(Boolean);
    if (!summaries.length) {
      return {
        reply: NOT_FOUND_REPLY,
        sources: uniqueSourceItems
      };
    }
    const { text: finalSummary } = await generateText({
      prompt: [
        `Combine the partial summaries into one final ${title}.`,
        'Use the following markdown sections:',
        ...summarySections,
        'Do not include a Sources section. Do not add a title above the first section.',
        'Cite pages inline in plain parentheses, e.g. "(p. 4)" or "(pp. 4-6)".',
        ...summaries
      ].join('\n\n'),
      systemInstruction,
      temperature: 0.2
    });
    const reply = stripTrailingSources(String(finalSummary || summaries.join('\n\n')).trim()) || NOT_FOUND_REPLY;
    return {
      reply: [confidenceLine, reply].filter(Boolean).join('\n\n'),
      sources: uniqueSourceItems
    };
  }

  // Each action gets the shape a student expects from it; the card in the UI
  // already shows the title, so the model must not print one.
  const structureMap = {
    quiz: 'For each question: the question, options A-D on separate lines, then "**Answer:**" and a one-line explanation. Write 5 questions unless asked otherwise.',
    notes: 'Return a "## Key Points" section of 5-8 bullets, each starting with a **bold short label** followed by one sentence. Optionally finish with "## Key Terms" (term — meaning).',
    simple: 'Start with a 2-3 sentence plain-language explanation, then a short bulleted list of the ideas a beginner must remember. Use an everyday example only if the notes support it.',
    compare: 'Use a compact markdown table or paired bullets, then a one-line takeaway.',
    definition: 'Give the definition in one bold sentence, then the key distinctions as bullets.',
    answer: 'Lead with the direct answer in 1-3 sentences, then supporting explanation as short paragraphs or bullets. Add headings only if the answer is long.'
  };

  const prompt = [
    `Context used: ${contextLabel}`,
    `Question or request: ${question}`,
    '',
    'Use only the uploaded notes below. Passages marked "Summary of" are condensed overviews; prefer the original passages for exact facts.',
    'Cite source page numbers inline in plain parentheses, for example "(p. 4)" or "(pp. 4-6)". Never use 【】 brackets.',
    'Do not start with a title or a heading that repeats the request.',
    `If the answer is missing from the notes, say: "${NOT_FOUND_REPLY}"`,
    structureMap[action] || structureMap.answer,
    '',
    'Uploaded notes:',
    contextText
  ].join('\n');

  const { text } = await generateText({
    prompt: `${instruction}\n\n${prompt}`,
    systemInstruction,
    temperature: action === 'quiz' ? 0.4 : 0.2
  });

  const reply = stripTrailingSources(String(text || '').replace(/\r/g, '').trim()) || NOT_FOUND_REPLY;
  return {
    reply: [confidenceLine, reply].filter(Boolean).join('\n\n'),
    sources: uniqueSourceItems
  };
}

async function answerBookTutorRequest({
  bookId,
  chapterId,
  topicId,
  nodeId,
  pageNumber,
  question,
  scope = 'book',
  selectedTopicTitle,
  selectedChapterTitle,
  selectedNodeTitle,
  focusText,
  focusLabel,
  focusPageNumber,
  forceAction
}) {
  const route = routeQuery({ question, scope, forceAction });
  const chunks = await retrieveRelevantChunks({
    bookId,
    chapterId,
    topicId,
    nodeId,
    pageNumber,
    question,
    scope,
    route
  });

  const contextLabel = [
    scope === 'page' ? `Current page ${pageNumber}` : null,
    scope === 'node' ? `Node: ${selectedNodeTitle || nodeId || 'selected node'}` : null,
    scope === 'topic' ? `Topic: ${selectedTopicTitle || topicId || 'selected topic'}` : null,
    scope === 'chapter' ? `Chapter: ${selectedChapterTitle || chapterId || 'selected chapter'}` : null,
    scope === 'book' ? 'Full book' : null
  ].filter(Boolean).join(' | ');

  const reply = await renderTutorResponse({
    action: route.action,
    question,
    chunks,
    contextLabel,
    focusText,
    focusLabel,
    focusPageNumber
  });

  return {
    action: route.action,
    route: route.granularity,
    chunks,
    contextLabel,
    reply: reply.reply,
    sources: reply.sources || []
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Status
// ─────────────────────────────────────────────────────────────────────────────

async function getBookKnowledgeSnapshot(bookId) {
  const knowledge = await getOrCreateBookKnowledge(bookId);
  const bookObjectId = toObjectId(bookId) || bookId;
  const activeBuildId = knowledge.activeBuildId || '';
  const [pageCount, chunkCount, emptyCount, indexStatus] = await Promise.all([
    BookPage.countDocuments({ bookId: bookObjectId }),
    activeBuildId ? BookChunk.countDocuments({ bookId: bookObjectId, buildId: activeBuildId, kind: 'chunk' }) : 0,
    BookPage.countDocuments({ bookId: bookObjectId, processingStatus: 'empty' }),
    getSearchIndexStatus(BookChunk.collection)
  ]).catch(() => [0, 0, 0, { vector: 'unavailable', text: 'unavailable' }]);

  // While a book is re-indexed in the background the previous build is still
  // served, so report it as usable instead of blocking the AI tutor.
  const rawStatus = normalizeStatus(knowledge.status);
  const reindexing = ACTIVE_STATUSES.has(rawStatus) && chunkCount > 0;
  const status = reindexing ? 'completed' : rawStatus;

  let vectorIndexStatus = knowledge.vectorIndexStatus || 'not_started';
  if (status === 'completed') {
    vectorIndexStatus = indexStatus.vector === 'ready' && indexStatus.text === 'ready'
      ? 'ready (atlas hybrid)'
      : indexStatus.vector === 'building' || indexStatus.text === 'building'
        ? 'ready (atlas index building, using local search)'
        : 'ready (local search)';
  }

  return {
    ...knowledge,
    status,
    reindexing,
    progressMessage: knowledge.message || '',
    message: reindexing ? `Ready — upgrading the index in the background (${knowledge.message || 'working'})` : knowledge.message,
    totalPages: knowledge.totalPages || pageCount,
    extractedPages: knowledge.extractedPages || pageCount - emptyCount,
    emptyPages: knowledge.emptyPages || emptyCount,
    totalChunks: knowledge.totalChunks || chunkCount,
    embeddedChunks: knowledge.embeddedChunks || chunkCount,
    vectorIndexStatus,
    searchIndexes: indexStatus,
    lastProcessingError: knowledge.lastProcessingError || ''
  };
}

module.exports = {
  queueBookKnowledge,
  processBookKnowledge,
  getBookKnowledgeSnapshot,
  answerBookTutorRequest,
  retrieveRelevantChunks,
  startRagBackgroundServices,
  deleteBookKnowledge,
  inferAgentAction: inferAction,
  cleanText,
  PIPELINE_VERSION,
  // exported for tests / scripts
  summaryPassagesFromTree,
  storagePathFromUrl
};
