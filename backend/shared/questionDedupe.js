/**
 * 0-Token Question Bank Redundancy & Similarity Guard.
 * Uses normalized token sets + Jaccard similarity so duplicate detection
 * costs 0 AI tokens and runs in milliseconds.
 */

const STOP_WORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'of', 'for', 'to', 'and',
  'or', 'a', 'an', 'what', 'which', 'who', 'when', 'where', 'why', 'how', 'does',
  'do', 'did', 'with', 'from', 'by', 'as', 'into', 'following', 'among', 'ncc',
]);

function tokenizeQuestion(text = '') {
  const words = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(setA, setB) {
  if (!setA.size || !setB.size) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Compares candidate questions against existing Question Bank items.
 * @param {Array<Object>} candidates
 * @param {Array<Object>} existingQuestions
 * @param {number} threshold
 * @returns {{ unique: Array, flagged: Array }}
 */
function checkCandidatesRedundancy(candidates = [], existingQuestions = [], threshold = 0.75) {
  const existingSets = existingQuestions.map((q) => ({
    id: q._id,
    text: q.questionText,
    tokens: tokenizeQuestion(q.questionText),
  }));

  const unique = [];
  const flagged = [];
  const seenInBatch = [];

  for (const cand of candidates) {
    const candTokens = tokenizeQuestion(cand.questionText);
    let matched = null;
    let bestScore = 0;

    for (const ex of [...existingSets, ...seenInBatch]) {
      const score = jaccardSimilarity(candTokens, ex.tokens);
      if (score >= threshold && score > bestScore) {
        bestScore = score;
        matched = ex;
      }
    }

    if (matched) {
      flagged.push({
        ...cand,
        isRedundant: true,
        similarityPct: Math.round(bestScore * 100),
        similarTo: matched.text,
        existingId: matched.id || null,
      });
    } else {
      seenInBatch.push({ text: cand.questionText, tokens: candTokens });
      unique.push({ ...cand, isRedundant: false });
    }
  }

  return { unique, flagged };
}

/**
 * Scans an array of stored questions and returns near-duplicate pairs.
 */
function findRedundantPairs(questions = [], threshold = 0.75) {
  const tokenized = questions.map((q) => ({
    doc: q,
    tokens: tokenizeQuestion(q.questionText),
  }));

  const pairs = [];
  for (let i = 0; i < tokenized.length; i++) {
    for (let j = i + 1; j < tokenized.length; j++) {
      const score = jaccardSimilarity(tokenized[i].tokens, tokenized[j].tokens);
      if (score >= threshold) {
        pairs.push({
          similarityPct: Math.round(score * 100),
          questionA: {
            _id: tokenized[i].doc._id,
            questionText: tokenized[i].doc.questionText,
            subjectCode: tokenized[i].doc.subjectCode,
            difficulty: tokenized[i].doc.difficulty,
          },
          questionB: {
            _id: tokenized[j].doc._id,
            questionText: tokenized[j].doc.questionText,
            subjectCode: tokenized[j].doc.subjectCode,
            difficulty: tokenized[j].doc.difficulty,
          },
        });
      }
    }
  }

  return pairs;
}

module.exports = {
  tokenizeQuestion,
  jaccardSimilarity,
  checkCandidatesRedundancy,
  findRedundantPairs,
};
