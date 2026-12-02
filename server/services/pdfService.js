'use strict';

const { PDFParse } = require('pdf-parse');
const { cleanTextKeepLines, wordCount, garbleScore } = require('./rag/textUtils');

const MIN_TEXT_LAYER_WORDS = 20;
const GARBLED_THRESHOLD = 0.25;
const OCR_RENDER_SCALE = Number(process.env.OCR_RENDER_SCALE) || 2;

/** Decide whether a page's embedded text layer can be trusted. */
function assessTextLayer(text) {
  const words = wordCount(text);
  const garble = garbleScore(text);
  if (words < MIN_TEXT_LAYER_WORDS) return { usable: false, reason: words ? 'too-little-text' : 'no-text-layer', garble };
  if (garble >= GARBLED_THRESHOLD) return { usable: false, reason: 'garbled-text-layer', garble };
  return { usable: true, reason: '', garble };
}

async function renderPage(parser, pageNumber) {
  const shot = await parser.getScreenshot({
    partial: [pageNumber],
    scale: OCR_RENDER_SCALE,
    imageDataUrl: false,
    imageBuffer: true
  });
  const page = shot?.pages?.[0];
  if (!page?.data?.length) throw new Error('Could not render page image');
  return Buffer.from(page.data);
}

/**
 * Extract text from every page of a PDF. Pages with no usable text layer are
 * rendered and OCR'd (unless options.ocr === false).
 *
 * @returns {Promise<Array<{pageNumber, text, status, extractionMethod, errorMessage, ocrConfidence}>>}
 *   text keeps line breaks so the chunker can see headings/paragraphs.
 */
async function extractPdfPages(buffer, { ocr = true, onPage } = {}) {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    throw new Error('A PDF buffer is required');
  }

  const parser = new PDFParse({ data: buffer });
  try {
    const info = await parser.getInfo({ parsePageInfo: true });
    const totalPages = Number(info?.total || info?.pages?.length || 0);
    if (!Number.isFinite(totalPages) || totalPages <= 0) {
      throw new Error('Unable to determine PDF page count');
    }

    // OCR is loaded lazily so IELTS/other callers that never hit a scanned page
    // do not pay for the Tesseract worker.
    let ocrService = null;
    const getOcr = () => {
      if (!ocrService) ocrService = require('./rag/ocrService');
      return ocrService;
    };

    const pages = [];
    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
      const page = {
        pageNumber,
        text: '',
        status: 'empty',
        extractionMethod: 'pdf-parse',
        errorMessage: '',
        ocrConfidence: null
      };

      let layerText = '';
      try {
        const result = await parser.getText({ partial: [pageNumber] });
        layerText = cleanTextKeepLines(result?.pages?.[0]?.text ?? result?.text ?? '');
      } catch (err) {
        page.errorMessage = err?.message || 'Failed to extract page text';
      }

      const assessment = assessTextLayer(layerText);
      if (assessment.usable || !ocr || !getOcr().OCR_ENABLED) {
        page.text = assessment.reason === 'garbled-text-layer' ? '' : layerText;
        if (!assessment.usable && assessment.reason === 'garbled-text-layer') {
          page.errorMessage = 'Text layer looks garbled (legacy font?) and OCR is disabled';
        }
      } else {
        try {
          const image = await renderPage(parser, pageNumber);
          const result = await getOcr().ocrPageImage(image);
          // Keep a short-but-clean text layer if OCR found less than it.
          const keepLayer = assessment.reason === 'too-little-text' && wordCount(layerText) >= wordCount(result.text);
          page.text = keepLayer ? layerText : result.text;
          page.extractionMethod = keepLayer ? 'pdf-parse' : result.method;
          page.ocrConfidence = keepLayer ? null : result.confidence;
          page.errorMessage = '';
        } catch (err) {
          page.text = assessment.reason === 'garbled-text-layer' ? '' : layerText;
          page.errorMessage = `OCR failed: ${err?.message || 'unknown error'}`;
        }
      }

      if (page.text) page.status = 'completed';
      else if (page.errorMessage && !layerText) page.status = 'failed';
      pages.push(page);
      if (typeof onPage === 'function') {
        try { await onPage(page, totalPages); } catch (_) { /* progress callbacks never break extraction */ }
      }
    }

    return pages;
  } finally {
    if (typeof parser.destroy === 'function') {
      await parser.destroy().catch(() => {});
    }
  }
}

/** Cheap check used at upload time: is this really a PDF? */
function looksLikePdf(headBytes) {
  if (!headBytes || headBytes.length < 5) return false;
  const head = Buffer.from(headBytes).subarray(0, 1024).toString('latin1');
  return head.includes('%PDF-');
}

module.exports = {
  extractPdfPages,
  assessTextLayer,
  looksLikePdf
};
