const mongoose = require('mongoose');

const bookChunkSchema = new mongoose.Schema({
  bookId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Book',
    required: true,
    index: true
  },
  chapterId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null,
    index: true
  },
  pageNumbers: {
    type: [Number],
    default: []
  },
  nodeId: {
    type: String,
    default: '',
    index: true
  },
  nodeType: {
    type: String,
    default: '',
    index: true
  },
  topicId: {
    type: String,
    default: '',
    index: true
  },
  chunkIndex: {
    type: Number,
    default: 0
  },
  pageStart: {
    type: Number,
    required: true,
    index: true
  },
  pageEnd: {
    type: Number,
    required: true,
    index: true
  },
  text: {
    type: String,
    required: true
  },
  // 'chunk' = passage from the PDF; 'summary' = RAPTOR-style summary of a
  // knowledge-tree node (chapter/topic/subtopic) used for overview questions.
  kind: {
    type: String,
    enum: ['chunk', 'summary'],
    default: 'chunk'
  },
  level: {
    type: Number,
    default: 0
  },
  nodeTitle: {
    type: String,
    default: ''
  },
  // Nearest heading above the chunk in the PDF.
  heading: {
    type: String,
    default: ''
  },
  // Contextual-retrieval note (breadcrumb + LLM sentence situating the chunk).
  context: {
    type: String,
    default: ''
  },
  // context + text: what the full-text (BM25) index searches.
  searchText: {
    type: String,
    default: ''
  },
  buildId: {
    type: String,
    default: '',
    index: true
  },
  embeddingModel: {
    type: String,
    default: ''
  },
  embedding: {
    type: [Number],
    default: []
  },
  tokenCount: {
    type: Number,
    default: 0
  }
}, { timestamps: true });

bookChunkSchema.index({ bookId: 1, chapterId: 1, topicId: 1, pageStart: 1 });
bookChunkSchema.index({ bookId: 1, buildId: 1, kind: 1 });

module.exports = mongoose.model('BookChunk', bookChunkSchema);
