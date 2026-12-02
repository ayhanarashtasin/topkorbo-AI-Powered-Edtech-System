'use strict';

const { cleanText, cleanTextKeepLines, wordCount } = require('./textUtils');

/**
 * Structure-aware chunker.
 *
 * Why it changed: the previous chunker produced 650-word windows, but the
 * embedding model only reads ~256-512 tokens, so most of every chunk was
 * never embedded. It also cut mid-sentence and ignored headings.
 *
 * Now: sentences are packed into ~220-word chunks (hard cap 320), a heading
 * starts a new chunk, the nearest heading is remembered for each chunk (it is
 * used as retrieval context), and a short sentence overlap is carried over.
 */

const DEFAULTS = {
  targetWords: 220,
  maxWords: 320,
  minWords: 60,
  overlapWords: 40
};

const HEADING_KEYWORDS = /^(chapter|unit|lesson|section|part|module|topic|appendix|exercise|অধ্যায়|অধ্যায়|পরিচ্ছেদ|অনুচ্ছেদ|পাঠ|ইউনিট|অংশ)(?=$|[\s:.\-–—\d০-৯])/iu; // \b is ASCII-only in JS, so it never matches after Bangla
const NUMBERED_HEADING = /^((\d+|[ivxlcdm]+|[০-৯]+)([.)]\d*)*[.)]?|[a-z][.)])\s+\S/iu;
const SENTENCE_SPLIT = /(?<=[.!?।॥])\s+(?=\S)/u;

function isHeadingLine(line, nextLine) {
  const text = line.trim();
  if (!text || text.length > 90) return false;
  const words = text.split(/\s+/).length;
  if (words > 12) return false;
  if (/[.,;]$/.test(text) && !/^\d+(\.\d+)*\.$/.test(text)) return false;
  if (HEADING_KEYWORDS.test(text)) return true;
  if (NUMBERED_HEADING.test(text) && words <= 10 && !/[.!?।]\s*$/.test(text)) return true;
  const letters = text.replace(/[^\p{L}]/gu, '');
  if (letters.length >= 4 && /^[^\p{Ll}]+$/u.test(letters) && /\p{Lu}/u.test(letters)) return true; // ALL CAPS
  if (/:$/.test(text) && words <= 8) return true;
  // A short line followed by a much longer line often marks a heading.
  if (words <= 6 && nextLine && nextLine.trim().split(/\s+/).length >= 10 && /^\p{Lu}/u.test(text) && !/[.!?।]$/.test(text)) {
    return true;
  }
  return false;
}

/** Turn one page into an ordered list of { type: 'heading'|'sentence', text }. */
function pageToUnits(pageText) {
  const lines = cleanTextKeepLines(pageText).split('\n');
  const units = [];
  let buffer = [];

  const flushBuffer = () => {
    if (!buffer.length) return;
    // Re-join hyphenated line breaks ("photo-\nsynthesis") and wrapped lines.
    const paragraph = buffer.join('\n').replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2').replace(/\n/g, ' ');
    buffer = [];
    for (const sentence of cleanText(paragraph).split(SENTENCE_SPLIT)) {
      const s = sentence.trim();
      if (s) units.push({ type: 'sentence', text: s });
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) {
      flushBuffer();
      continue;
    }
    if (isHeadingLine(line, lines[i + 1])) {
      flushBuffer();
      units.push({ type: 'heading', text: cleanText(line) });
      continue;
    }
    buffer.push(line);
  }
  flushBuffer();
  return units;
}

/** Split a single over-long sentence (tables, OCR without punctuation) by words. */
function splitLongSentence(text, maxWords) {
  const words = cleanText(text).split(' ');
  if (words.length <= maxWords) return [text];
  const parts = [];
  for (let i = 0; i < words.length; i += maxWords) {
    parts.push(words.slice(i, i + maxWords).join(' '));
  }
  return parts;
}

/**
 * @param {Array<{pageNumber:number, text:string}>} pages
 * @returns {Array<{chunkIndex, pageStart, pageEnd, pageNumbers, heading, text}>}
 */
function chunkPages(pages, options = {}) {
  const { targetWords, maxWords, minWords, overlapWords } = { ...DEFAULTS, ...options };
  const chunks = [];
  let current = [];          // [{ text, words, pageNumber }]
  let currentWords = 0;
  let currentHeading = '';
  let chunkHeading = '';

  const emit = ({ carryOverlap }) => {
    if (!current.length) return;
    const text = current.map((s) => s.text).join(' ').trim();
    const pageNumbers = Array.from(new Set(current.map((s) => s.pageNumber))).sort((a, b) => a - b);
    if (text) {
      chunks.push({
        chunkIndex: chunks.length + 1,
        pageStart: pageNumbers[0],
        pageEnd: pageNumbers[pageNumbers.length - 1],
        pageNumbers,
        heading: chunkHeading,
        text
      });
    }
    let carried = [];
    if (carryOverlap && overlapWords > 0) {
      let words = 0;
      for (let i = current.length - 1; i >= 0 && words < overlapWords; i -= 1) {
        if (current[i].words > overlapWords) break;
        carried.unshift(current[i]);
        words += current[i].words;
      }
      // Never carry the whole chunk over.
      if (carried.length === current.length) carried = [];
    }
    current = carried;
    currentWords = carried.reduce((sum, s) => sum + s.words, 0);
    chunkHeading = currentHeading;
  };

  for (const page of pages || []) {
    const pageNumber = Number(page.pageNumber) || 1;
    for (const unit of pageToUnits(page.text)) {
      if (unit.type === 'heading') {
        // Start a fresh chunk at a heading, unless the open chunk is still tiny
        // (then the heading simply joins it).
        if (currentWords >= minWords) emit({ carryOverlap: false });
        currentHeading = unit.text;
        if (!current.length || currentWords < minWords) chunkHeading = unit.text;
        current.push({ text: unit.text, words: wordCount(unit.text), pageNumber });
        currentWords += wordCount(unit.text);
        continue;
      }
      for (const piece of splitLongSentence(unit.text, maxWords)) {
        const words = wordCount(piece);
        if (currentWords + words > maxWords && currentWords > 0) {
          emit({ carryOverlap: true });
        }
        if (!current.length) chunkHeading = currentHeading;
        current.push({ text: piece, words, pageNumber });
        currentWords += words;
        if (currentWords >= targetWords) emit({ carryOverlap: true });
      }
    }
  }

  // Merge a tiny trailing chunk into the previous one instead of emitting a stub.
  const onlyOverlapLeft = chunks.length && current.every((s) => chunks[chunks.length - 1].text.includes(s.text));
  if (current.length && !onlyOverlapLeft) {
    if (currentWords < minWords && chunks.length) {
      const last = chunks[chunks.length - 1];
      const extra = current.filter((s) => !last.text.includes(s.text));
      if (extra.length) {
        last.text = `${last.text} ${extra.map((s) => s.text).join(' ')}`.trim();
        last.pageNumbers = Array.from(new Set([...last.pageNumbers, ...extra.map((s) => s.pageNumber)])).sort((a, b) => a - b);
        last.pageEnd = last.pageNumbers[last.pageNumbers.length - 1];
      }
    } else {
      emit({ carryOverlap: false });
    }
  }

  return chunks;
}

module.exports = {
  chunkPages,
  pageToUnits,
  isHeadingLine,
  CHUNK_DEFAULTS: DEFAULTS
};
