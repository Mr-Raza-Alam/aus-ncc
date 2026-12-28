/**
 * Lazily loads pdf-parse only when a PDF extraction is actually requested,
 * avoiding native @napi-rs/canvas warnings/failures on serverless cold starts.
 */
async function parsePdfBuffer(buffer) {
  const mod = require('pdf-parse');
  if (typeof mod === 'function') {
    const parsed = await mod(buffer);
    return parsed?.text || '';
  }
  if (typeof mod?.PDFParse === 'function') {
    const parser = new mod.PDFParse({ data: buffer });
    try {
      const parsed = await parser.getText();
      return parsed?.text || '';
    } finally {
      if (typeof parser.destroy === 'function') {
        await parser.destroy().catch(() => {});
      }
    }
  }
  return '';
}

/**
 * Strips repeated page numbers, TOC dot leaders, and excessive whitespace
 * from extracted PDF text to maximize signal-to-noise for Free-Tier AI tokens.
 */
function cleanExtractedPdfText(rawText = '') {
  return String(rawText)
    .replace(/\r\n/g, '\n')
    .replace(/\.{4,}/g, ' ') // Remove TOC dot leaders (......)
    .replace(/^\s*(page\s*\d+(\s*of\s*\d+)?|-?\s*\d+\s*-?)\s*$/gim, '') // Standalone page numbers
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Fetches a PDF from a public URL (e.g. Cloudflare R2) and extracts cleaned text.
 * @param {string} url
 * @param {number} maxChars
 * @returns {Promise<string>}
 */
async function extractTextFromPdfUrl(url, maxChars = 6000) {
  if (!url || !/^https?:\/\//i.test(url)) return '';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return '';
    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const rawText = await parsePdfBuffer(buffer);
    const cleaned = cleanExtractedPdfText(rawText);
    return cleaned.slice(0, maxChars);
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Extracts and evenly budgets cleaned text across multiple topic PDFs
 * so combined context stays within a strict character/token budget.
 * @param {Array<{ title: string, fileUrl: string }>} topicItems
 * @param {number} totalBudgetChars
 * @returns {Promise<{ combinedText: string, usedTitles: string[] }>}
 */
async function extractTextFromTopicPdfs(topicItems = [], totalBudgetChars = 10000) {
  const valid = (Array.isArray(topicItems) ? topicItems : []).filter((t) => t?.fileUrl);
  if (valid.length === 0) return { combinedText: '', usedTitles: [] };

  const perFileBudget = Math.max(1500, Math.floor(totalBudgetChars / valid.length));
  const chunks = [];
  const usedTitles = [];

  for (const item of valid) {
    const text = await extractTextFromPdfUrl(item.fileUrl, perFileBudget);
    if (text) {
      usedTitles.push(item.title || 'Topic Notes');
      chunks.push(`--- TOPIC: ${item.title || 'Study Notes'} ---\n${text}`);
    }
  }

  return {
    combinedText: chunks.join('\n\n').slice(0, totalBudgetChars),
    usedTitles,
  };
}

module.exports = {
  cleanExtractedPdfText,
  extractTextFromPdfUrl,
  extractTextFromTopicPdfs,
};
