'use strict';

/**
 * Text helpers shared by the book RAG pipeline.
 *
 * Everything here is Unicode-aware: the previous implementation tokenised with
 * /[^a-z0-9]+/ which silently dropped every Bangla character, so keyword
 * scoring was always 0 for Bangla books.
 */

const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

// Characters that show up when a PDF was typeset with a legacy (non-Unicode)
// Bangla font such as SutonnyMJ / Bijoy. The text layer then extracts as Latin
// gibberish ("Avgv‡`i †`‡k"), which is useless for search and must be OCR'd.
const LEGACY_BANGLA_GLYPHS = /[‡†¨©®ˆ˜¯Ÿ¦ÿ¤¡¢£¥§«»±µ¶·¸¹º¼½¾¿ÐÑ×Þßðñ÷þ]/g;

const BANGLA_RANGE = /[ঀ-৿]/g;

// Small multilingual stop-word list (English + common Bangla particles).
const STOP_WORDS = new Set([
  'a', 'an', 'is', 'am', 'be', 'of', 'in', 'on', 'at', 'to', 'by', 'as', 'it', 'or', 'if', 'so', 'do',
  'we', 'me', 'my', 'he', 'us', 'up',
  'the', 'and', 'for', 'are', 'was', 'were', 'with', 'that', 'this', 'from', 'what',
  'which', 'who', 'whom', 'how', 'why', 'when', 'where', 'does', 'did', 'has', 'have',
  'had', 'not', 'but', 'its', 'into', 'about', 'than', 'then', 'them', 'they', 'their',
  'there', 'these', 'those', 'can', 'could', 'should', 'would', 'will', 'shall', 'may',
  'might', 'also', 'such', 'other', 'any', 'all', 'some', 'more', 'most', 'very', 'much',
  'many', 'each', 'our', 'your', 'you', 'his', 'her', 'him', 'she', 'one', 'two', 'per',
  'explain', 'describe', 'tell', 'give', 'please', 'mean', 'means', 'define',
  'এবং', 'ও', 'কি', 'কী', 'কে', 'যে', 'এই', 'সেই', 'একটি', 'করে', 'হয়', 'হয়', 'থেকে',
  'জন্য', 'সাথে', 'তার', 'তাদের', 'আর', 'বা', 'না', 'নয়', 'নয়', 'ছিল', 'হবে', 'কোন',
  'কোনো', 'কেন', 'কিভাবে', 'কীভাবে', 'এর', 'এটি', 'যা', 'তা', 'বলতে', 'বোঝায়', 'বোঝায়'
]);

/** Collapse all whitespace (use for prompts, dedupe keys, word counts). */
function cleanText(text) {
  return String(text || '')
    .replace(CONTROL_CHARS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Clean but keep line breaks, so paragraphs and headings survive for chunking. */
function cleanTextKeepLines(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHARS, ' ')
    .replace(/[ \t\f\v ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function wordCount(text) {
  const clean = cleanText(text);
  return clean ? clean.split(' ').length : 0;
}

/**
 * Unicode tokeniser. Normalises to NFC so Bangla text extracted from different
 * PDFs (pre-composed vs. decomposed vowel signs) produces identical tokens.
 * Keeps combining marks (\p{M}) so Bangla words are not split apart.
 */
function tokenize(text, { keepStopWords = false } = {}) {
  const normalized = String(text || '').normalize('NFC').toLowerCase();
  const tokens = normalized.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}_'-]*/gu) || [];
  return tokens
    .map((token) => token.replace(/^['-]+|['-]+$/g, ''))
    .filter((token) => token.length > 1 || /\p{N}/u.test(token))
    .filter((token) => keepStopWords || !STOP_WORDS.has(token));
}

function banglaRatio(text) {
  const clean = String(text || '').replace(/\s+/g, '');
  if (!clean) return 0;
  return (clean.match(BANGLA_RANGE) || []).length / clean.length;
}

/** 'bn' | 'en' | 'mixed' — used to pick the OCR language and prompt language. */
function detectScript(text) {
  const ratio = banglaRatio(text);
  if (ratio > 0.5) return 'bn';
  if (ratio > 0.1) return 'mixed';
  return 'en';
}

/**
 * Heuristic 0..1 score of how likely a text layer is garbage (legacy-font
 * Bangla, broken encodings, symbol soup). >= 0.25 means "do not trust it".
 */
function garbleScore(text) {
  const clean = String(text || '').replace(/\s+/g, '');
  if (clean.length < 40) return 0;
  const legacy = (clean.match(LEGACY_BANGLA_GLYPHS) || []).length / clean.length;
  const replacement = (clean.match(/�/g) || []).length / clean.length;
  const letters = (clean.match(/[\p{L}\p{N}]/gu) || []).length / clean.length;
  let score = 0;
  if (legacy > 0.015) score += Math.min(1, legacy * 12);
  if (replacement > 0.01) score += Math.min(1, replacement * 20);
  if (letters < 0.6) score += (0.6 - letters) * 2;
  return Math.min(1, score);
}

/**
 * Normalise model output for the tutor card: some models cite with 【pp.1-9】,
 * and some echo a title ("## AI Answer", "# Book Summary") that the card
 * already shows.
 */
const PAGE_REF = /\b(pp?)\.?\s*(\d+)(?:\s*[-‐‑‒–—]\s*(\d+))?/i;

function formatPageRef(match) {
  const m = String(match || '').match(PAGE_REF);
  if (!m) return null;
  const start = Number(m[2]);
  const end = m[3] ? Number(m[3]) : start;
  return end > start ? `pp. ${start}–${end}` : `p. ${start}`;
}

function tidyTutorMarkdown(text) {
  return String(text || '')
    // 【Section name (pp. 1-2)】 / 【p.3】 → (pp. 1–2) / (p. 3)
    .replace(/\s*[【〔]([^】〕\n]{1,160})[】〕]/g, (m, inner) => {
      const ref = formatPageRef(inner);
      return ref ? ` (${ref})` : ` (${inner.trim()})`;
    })
    // (Theory summary (p. 1)) / (Theory summary, p. 1) → (p. 1)
    .replace(/\(([^()\n]{1,80}?)[,\s]*\((pp?\.[^()\n]{1,20})\)\s*\)/gi, (m, label, ref) => `(${formatPageRef(ref) || ref})`)
    .replace(/\((?![^()\n]*\bpp?\.\s*\d[^()\n]*;)[^()\n]{0,60}?,\s*(pp?\.\s*\d+(?:\s*[-‐‑‒–—]\s*\d+)?)\)/gi, (m, ref) => `(${formatPageRef(ref)})`)
    // normalise every single-ref citation: (pp.4-4) → (p. 4), (p. 1‑2) → (pp. 1–2)
    .replace(/\((pp?\.?\s*\d+(?:\s*[-‐‑‒–—]\s*\d+)?)\)/gi, (m, ref) => `(${formatPageRef(ref) || ref})`)
    .replace(/[ \t]+\(/g, ' (')
    .replace(/^\s*(#{1,3}\s*)?\**(ai (answer|summary|quiz)|(book|page|chapter) summary)\**\s*:?\s*\n+/i, '')
    .trim();
}


module.exports = {
  tidyTutorMarkdown,
  cleanText,
  cleanTextKeepLines,
  wordCount,
  tokenize,
  banglaRatio,
  detectScript,
  garbleScore,
  STOP_WORDS
};
