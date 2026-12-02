'use strict';

const { tokenize, garbleScore, detectScript, wordCount } = require('./textUtils');
const { chunkPages, isHeadingLine } = require('./chunker');
const { reciprocalRankFusion, bm25Rank, buildFilters } = require('./hybridSearch');
const { routeQuery } = require('./queryRouter');

const sentence = (n, word = 'photosynthesis') =>
  `Plants use ${word} to turn light into chemical energy number ${n}.`;

describe('textUtils', () => {
  test('tokenize keeps Bangla words (old tokenizer dropped them)', () => {
    const tokens = tokenize('সালোকসংশ্লেষণ হলো উদ্ভিদের খাদ্য তৈরির প্রক্রিয়া');
    expect(tokens).toEqual(expect.arrayContaining(['সালোকসংশ্লেষণ', 'উদ্ভিদের', 'প্রক্রিয়া']));
  });

  test('tokenize normalises Unicode so composed/decomposed forms match', () => {
    const decomposed = 'প্রক্রিয়া'.normalize('NFD');
    expect(tokenize(decomposed)).toEqual(tokenize('প্রক্রিয়া'.normalize('NFC')));
  });

  test('tokenize drops English stop words but keeps numbers', () => {
    expect(tokenize('What is the role of DNA in 1953?')).toEqual(['role', 'dna', '1953']);
  });

  test('garbleScore flags legacy Bijoy/SutonnyMJ text layers', () => {
    const bijoy = 'Avgv‡`i †`‡ki RvZxq msMxZ Avgvi †mvbvi evsjv, Avwg †Zvgvq fv‡jvevwm| wPiw`b †Zvgvi AvKvk, †Zvgvq evZvm';
    expect(garbleScore(bijoy)).toBeGreaterThanOrEqual(0.25);
    expect(garbleScore('The Mughal Empire was founded by Babur in 1526 after the First Battle of Panipat.')).toBeLessThan(0.25);
    expect(garbleScore('বাংলাদেশের জাতীয় সংগীত আমার সোনার বাংলা, আমি তোমায় ভালোবাসি। চিরদিন তোমার আকাশ')).toBeLessThan(0.25);
  });

  test('detectScript', () => {
    expect(detectScript('আমার সোনার বাংলা')).toBe('bn');
    expect(detectScript('Hello world')).toBe('en');
  });
});

describe('chunker', () => {
  test('detects common heading styles', () => {
    expect(isHeadingLine('Chapter 3: Cell Division')).toBe(true);
    expect(isHeadingLine('2.1 Mitosis')).toBe(true);
    expect(isHeadingLine('INTRODUCTION')).toBe(true);
    expect(isHeadingLine('অধ্যায় ৩')).toBe(true);
    expect(isHeadingLine('and then the cell divides into two daughter cells which are identical.')).toBe(false);
  });

  test('chunks stay within the embedding window and keep page numbers', () => {
    const pageText = Array.from({ length: 60 }, (_, i) => sentence(i)).join(' ');
    const chunks = chunkPages([
      { pageNumber: 1, text: pageText },
      { pageNumber: 2, text: pageText }
    ]);
    expect(chunks.length).toBeGreaterThan(3);
    for (const chunk of chunks) {
      expect(wordCount(chunk.text)).toBeLessThanOrEqual(320);
      expect(chunk.pageNumbers.length).toBeGreaterThan(0);
      expect(chunk.pageStart).toBeLessThanOrEqual(chunk.pageEnd);
    }
    expect(chunks.some((c) => c.pageNumbers.includes(2))).toBe(true);
  });

  test('never cuts a sentence in half', () => {
    const pageText = Array.from({ length: 80 }, (_, i) => sentence(i)).join(' ');
    for (const chunk of chunkPages([{ pageNumber: 1, text: pageText }])) {
      expect(chunk.text.trim().endsWith('.')).toBe(true);
    }
  });

  test('a heading starts a new chunk and is attached as chunk.heading', () => {
    const body = Array.from({ length: 15 }, (_, i) => sentence(i)).join(' ');
    const text = `1.1 Light Reactions\n${body}\n1.2 Calvin Cycle\n${body.replace(/photosynthesis/g, 'carbon fixation')}`;
    const chunks = chunkPages([{ pageNumber: 4, text }]);
    const calvin = chunks.find((c) => c.text.includes('carbon fixation'));
    expect(calvin.heading).toBe('1.2 Calvin Cycle');
    expect(chunks[0].heading).toBe('1.1 Light Reactions');
  });

  test('splits Bangla sentences on the dari (।)', () => {
    const bn = Array.from({ length: 70 }, (_, i) => `উদ্ভিদ সূর্যের আলো ব্যবহার করে খাদ্য তৈরি করে ${i}।`).join(' ');
    const chunks = chunkPages([{ pageNumber: 1, text: bn }]);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.text.trim().endsWith('।')).toBe(true);
  });

  test('empty input yields no chunks', () => {
    expect(chunkPages([])).toEqual([]);
    expect(chunkPages([{ pageNumber: 1, text: '   ' }])).toEqual([]);
  });
});

describe('hybrid search helpers', () => {
  test('RRF rewards documents ranked well by both lists', () => {
    const a = { _id: 'a' }; const b = { _id: 'b' }; const c = { _id: 'c' };
    const fused = reciprocalRankFusion([[a, b, c], [b, c, a]]);
    expect(fused[0]._id).toBe('b');
  });

  test('BM25 finds exact Bangla terms', () => {
    const docs = [
      { _id: 1, text: 'মুঘল সাম্রাজ্য প্রতিষ্ঠা করেন বাবর' },
      { _id: 2, text: 'সালোকসংশ্লেষণ উদ্ভিদের খাদ্য তৈরির প্রক্রিয়া' },
      { _id: 3, text: 'The cell is the basic unit of life' }
    ];
    expect(bm25Rank('সালোকসংশ্লেষণ কী', docs)[0]._id).toBe(2);
  });

  test('filters exclude summary nodes for detail search and scope by build', () => {
    const { mql, searchFilter, searchMustNot } = buildFilters({
      bookId: '6a452924a5a969b0d27292d6',
      buildId: 'b1',
      kind: 'chunk',
      pageRange: { start: 3, end: 5 }
    });
    expect(mql.kind).toEqual({ $ne: 'summary' });
    expect(mql.buildId).toBe('b1');
    expect(mql.pageStart).toEqual({ $lte: 5 });
    expect(mql.pageEnd).toEqual({ $gte: 3 });
    expect(searchFilter.some((f) => f.equals?.path === 'buildId')).toBe(true);
    expect(searchMustNot).toHaveLength(1);
  });
});

describe('query router', () => {
  test('detail questions go to chunks', () => {
    expect(routeQuery({ question: 'Who founded the Mughal empire?', scope: 'book' }).granularity).toBe('detail');
  });
  test('summaries use the tree', () => {
    const r = routeQuery({ question: 'Summarize this chapter', scope: 'chapter' });
    expect(r.action).toBe('summary');
    expect(r.granularity).toBe('overview');
  });
  test('Bangla summary request is recognised', () => {
    expect(routeQuery({ question: 'এই অধ্যায়ের সারাংশ দাও', scope: 'chapter' }).action).toBe('summary');
  });
  test('comparisons mix summaries and passages', () => {
    expect(routeQuery({ question: 'difference between mitosis and meiosis', scope: 'book' }).granularity).toBe('mixed');
  });
  test('page scope is always detail', () => {
    expect(routeQuery({ question: 'summarize', scope: 'page' }).granularity).toBe('detail');
  });
});

test('tidyTutorMarkdown normalises citations and drops echoed titles', () => {
  const { tidyTutorMarkdown } = require('./textUtils');
  const out = tidyTutorMarkdown('## AI Answer\n\nArtisans earn little【pp.1-9】. See 【p.3】 and (pp.4-6).');
  expect(out).toBe('Artisans earn little (pp. 1–9). See (p. 3) and (pp. 4–6).');
  expect(tidyTutorMarkdown('Integrity matters【Core Principles of Ethical Leadership (pp. 1‑2)】.'))
    .toBe('Integrity matters (pp. 1–2).');
  expect(tidyTutorMarkdown('Accountability (Theory summary (p. 1)). Trust (Comparison, p. 3). Truth (pp. 4‑4).'))
    .toBe('Accountability (p. 1). Trust (p. 3). Truth (p. 4).');
  expect(tidyTutorMarkdown('Bangla (p. 1‑2)।')).toBe('Bangla (pp. 1–2)।');
});

test('routeQuery sends key-point requests to notes', () => {
  expect(routeQuery({ question: 'Give the key points from this book', scope: 'book' }).action).toBe('notes');
  expect(routeQuery({ question: 'মূল পয়েন্টগুলো দাও', scope: 'book' }).action).toBe('notes');
  expect(routeQuery({ question: 'Summarize this page', scope: 'page' }).action).toBe('summary');
});
