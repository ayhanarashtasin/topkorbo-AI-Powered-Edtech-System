'use strict';

/**
 * OCR for PDF pages whose text layer is missing or unusable (scans, photos,
 * legacy-font Bangla).
 *
 * Route: Tesseract (ben+eng, local, free) first. If its confidence is low and
 * OCR_VISION_MODEL is configured, the page image is sent to a Groq vision
 * model, which handles messy scans and Bangla conjuncts much better.
 */

const path = require('path');
const fs = require('fs');
const { cleanTextKeepLines, wordCount } = require('./textUtils');

const OCR_LANGS = (process.env.OCR_LANGS || 'ben+eng').split('+').filter(Boolean);
const OCR_ENABLED = String(process.env.OCR_ENABLED || 'true').toLowerCase() !== 'false';
const VISION_MODEL = process.env.OCR_VISION_MODEL || '';
const VISION_MIN_TESSERACT_CONFIDENCE = Number(process.env.OCR_VISION_THRESHOLD) || 65;
const WORKER_IDLE_MS = 5 * 60 * 1000;
const CACHE_DIR = path.resolve(__dirname, '..', '..', 'tmp', 'tesseract');

let workerPromise = null;
let idleTimer = null;
let chain = Promise.resolve(); // Tesseract workers are single-threaded: serialise jobs.

function scheduleIdleShutdown() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(async () => {
    const pending = workerPromise;
    workerPromise = null;
    if (pending) {
      try { (await pending).terminate(); } catch (_) { /* ignore */ }
    }
  }, WORKER_IDLE_MS);
  if (typeof idleTimer.unref === 'function') idleTimer.unref();
}

function getWorker() {
  if (!workerPromise) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const { createWorker } = require('tesseract.js');
    workerPromise = createWorker(OCR_LANGS, 1, { cachePath: CACHE_DIR, logger: () => {} })
      .catch((err) => {
        workerPromise = null;
        throw err;
      });
  }
  return workerPromise;
}

async function runTesseract(imageBuffer) {
  const job = chain.then(async () => {
    const worker = await getWorker();
    const { data } = await worker.recognize(imageBuffer);
    return {
      text: cleanTextKeepLines(data?.text || ''),
      confidence: Number(data?.confidence) || 0
    };
  });
  chain = job.catch(() => {});
  try {
    return await job;
  } finally {
    scheduleIdleShutdown();
  }
}

async function runVisionModel(imageBuffer) {
  const Groq = require('groq-sdk');
  const apiKey = process.env.GROQ_API_KEY || process.env.LLM_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY is not configured');
  const client = new Groq({ apiKey });
  const dataUrl = `data:image/png;base64,${Buffer.from(imageBuffer).toString('base64')}`;
  const completion = await client.chat.completions.create({
    model: VISION_MODEL,
    temperature: 0,
    max_tokens: 4000,
    messages: [{
      role: 'user',
      content: [
        {
          type: 'text',
          text: [
            'Transcribe ALL text on this textbook page exactly as written.',
            'The page may be in Bangla, English or both: keep each in its original script, do not translate.',
            'Keep headings on their own lines and keep paragraph breaks.',
            'Write formulas in plain text. Skip page headers/footers and page numbers.',
            'Output only the transcription, nothing else.'
          ].join(' ')
        },
        { type: 'image_url', image_url: { url: dataUrl } }
      ]
    }]
  });
  return cleanTextKeepLines(completion?.choices?.[0]?.message?.content || '');
}

/**
 * OCR one rendered page image.
 * @returns {{ text, method: 'ocr-tesseract'|'ocr-vision', confidence }}
 */
async function ocrPageImage(imageBuffer) {
  if (!OCR_ENABLED) throw new Error('OCR is disabled (OCR_ENABLED=false)');

  let tesseract = null;
  let tesseractError = null;
  try {
    tesseract = await runTesseract(Buffer.from(imageBuffer));
  } catch (err) {
    tesseractError = err;
  }

  const weak = !tesseract || tesseract.confidence < VISION_MIN_TESSERACT_CONFIDENCE || wordCount(tesseract.text) < 15;
  if (weak && VISION_MODEL) {
    try {
      const text = await runVisionModel(imageBuffer);
      if (wordCount(text) >= Math.max(5, wordCount(tesseract?.text || '') * 0.5)) {
        return { text, method: 'ocr-vision', confidence: null };
      }
    } catch (err) {
      console.warn('[ocrService] vision OCR failed, keeping Tesseract result:', err.message);
    }
  }

  if (!tesseract) throw tesseractError || new Error('OCR failed');
  return { text: tesseract.text, method: 'ocr-tesseract', confidence: Math.round(tesseract.confidence) };
}

module.exports = {
  ocrPageImage,
  OCR_ENABLED,
  VISION_MODEL
};
