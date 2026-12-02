'use strict';

/**
 * Routes a student request to the retrieval strategy that suits it, without an
 * extra LLM call:
 *   detail    → fine-grained chunks (facts, definitions, "what is X")
 *   overview  → RAPTOR-style summary nodes from the knowledge tree first
 *               (summaries, "main idea of the chapter", study notes)
 *   mixed     → both (comparisons, "how does X relate to Y")
 * Research (RAG vs GraphRAG, 2025) shows flat chunk retrieval wins on detail
 * questions while hierarchical/graph context wins on broad ones, so we route.
 */

const { cleanText } = require('./textUtils');

const ACTION_PATTERNS = [
  ['summary', /(summari[sz]e|summary|tl;dr|short note|overview|সারাংশ|সারসংক্ষেপ|সংক্ষেপে|সংক্ষিপ্ত)/iu],
  ['notes', /(key points?|main points?|important points?|key takeaways|bullet points|মূল পয়েন্ট|মূল পয়েন্ট|গুরুত্বপূর্ণ (পয়েন্ট|পয়েন্ট|বিষয়|বিষয়)|detailed note|detailed notes|study notes|expand|elaborate|in detail|explain in detail|বিস্তারিত|নোট)/iu],
  ['quiz', /(quiz|mcq|multiple choice|objective question|question bank|practice question|প্রশ্ন তৈরি|কুইজ|বহুনির্বাচনী)/iu],
  ['simple', /(simply|simple words|easy words|beginner|basic terms|like i'?m|সহজ ভাষায়|সহজভাবে|সহজ করে)/iu],
  ['compare', /(compare|comparison|difference between|differences|contrast|versus|\bvs\.?\b|পার্থক্য|তুলনা)/iu],
  ['definition', /(definition|define|meaning of|what is meant by|সংজ্ঞা|অর্থ কী|বলতে কী বোঝ)/iu]
];

const OVERVIEW_HINTS = /(main (idea|point|theme|topic)s?|key (points|ideas|takeaways)|what is (this|the) (chapter|book|unit|section) about|whole (chapter|book)|entire (chapter|book)|all (topics|concepts)|outline|structure of|মূল (বিষয়|বিষয়|ভাব|কথা)|পুরো অধ্যায়|পুরো অধ্যায়|অধ্যায়টি|অধ্যায়টি)/iu;
const RELATION_HINTS = /(relat(e|ion|ionship)|connect(ed|ion)?|link(ed)? between|how does .+ (affect|influence|lead to)|cause|effect|impact|সম্পর্ক|প্রভাব|কারণ)/iu;

function inferAction(question) {
  const text = cleanText(question);
  if (!text) return 'answer';
  for (const [action, pattern] of ACTION_PATTERNS) {
    if (pattern.test(text)) return action;
  }
  return 'answer';
}

/**
 * @returns {{ action, granularity: 'detail'|'overview'|'mixed', candidateK, finalK }}
 */
function routeQuery({ question, scope = 'book', forceAction } = {}) {
  const action = forceAction || inferAction(question);
  const text = cleanText(question);
  const broadScope = scope === 'book' || scope === 'chapter';

  let granularity = 'detail';
  if (scope !== 'page') {
    if ((action === 'summary' || action === 'notes') && broadScope) granularity = 'overview';
    else if (OVERVIEW_HINTS.test(text) && broadScope) granularity = 'overview';
    else if (action === 'compare' || RELATION_HINTS.test(text)) granularity = 'mixed';
  }

  const finalK = {
    page: 4,
    node: 5,
    topic: 5,
    chapter: granularity === 'detail' ? 6 : 8,
    book: granularity === 'detail' ? 6 : 8
  }[scope] || 6;

  return { action, granularity, candidateK: 30, finalK };
}

module.exports = {
  routeQuery,
  inferAction
};
