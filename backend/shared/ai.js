/**
 * Central Sarthi AI Orchestrator & Backend Guardrail Layer
 *
 * Responsibilities:
 * 1. Sanitize & cap admin prompts/topics before sending to any external AI API.
 * 2. Route tasks to Google Gemini (GEMINI_API_KEY) or Sarvam AI (SARVAM_API_KEY).
 * 3. Enforce strict JSON schema validation on all MCQ & Event Plan responses.
 * 4. Return null gracefully when API keys are absent or rate-limited so callers
 *    can fall back cleanly without crashing.
 */

function sanitizePrompt(input = '', maxLen = 300) {
  return String(input || '')
    .replace(/<[^>]*>?/gm, ' ') // Strip HTML/script tags
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function stripMarkdownFences(raw = '') {
  return String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function parseJsonSafe(rawText) {
  try {
    return JSON.parse(stripMarkdownFences(rawText));
  } catch {
    return null;
  }
}

async function callGeminiJson({ systemPrompt, userPrompt, model = 'gemini-3.5-flash-lite' }) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.35,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return parseJsonSafe(text);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function callSarvamJson({ systemPrompt, userPrompt, model = 'sarvam-105b' }) {
  const apiKey = (process.env.SARVAM_API_KEY || '').trim();
  if (!apiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  try {
    const res = await fetch('https://api.sarvam.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.35,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || '';
    return parseJsonSafe(text);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function routeAiJson({ preferredProvider = 'gemini', systemPrompt, userPrompt }) {
  if (preferredProvider === 'sarvam') {
    const sarvam = await callSarvamJson({ systemPrompt, userPrompt });
    if (sarvam) return { provider: 'sarvam', data: sarvam };
    const gemini = await callGeminiJson({ systemPrompt, userPrompt });
    if (gemini) return { provider: 'gemini', data: gemini };
    return null;
  }

  const gemini = await callGeminiJson({ systemPrompt, userPrompt });
  if (gemini) return { provider: 'gemini', data: gemini };
  const sarvam = await callSarvamJson({ systemPrompt, userPrompt });
  if (sarvam) return { provider: 'sarvam', data: sarvam };
  return null;
}

/**
 * Validates and normalizes AI-generated MCQs against strict schema rules.
 */
function validateMcqBatch(rawList = [], fallbackTopic = 'General', fallbackDifficulty = 'medium') {
  const list = Array.isArray(rawList) ? rawList : rawList?.questions || [];
  const valid = [];

  for (const item of list) {
    const qText = sanitizePrompt(item?.questionText, 600);
    if (!qText || qText.length < 10) continue;

    let options = [];
    if (Array.isArray(item?.options)) {
      options = ['A', 'B', 'C', 'D'].map((id, idx) => {
        const found = item.options.find((o) => String(o?.id).toUpperCase() === id) || item.options[idx];
        return { id, text: sanitizePrompt(found?.text || found || '', 250) };
      });
    } else if (item?.options && typeof item.options === 'object') {
      options = ['A', 'B', 'C', 'D'].map((id) => ({
        id,
        text: sanitizePrompt(item.options[id] || '', 250),
      }));
    }

    if (options.some((o) => !o.text)) continue;

    const correct = String(item?.correctOption || item?.correctAnswer || '').trim().toUpperCase();
    if (!['A', 'B', 'C', 'D'].includes(correct)) continue;

    const diffRaw = String(item?.difficulty || fallbackDifficulty || 'medium').toLowerCase();
    const difficulty = ['easy', 'medium', 'hard'].includes(diffRaw) ? diffRaw : 'medium';

    valid.push({
      questionText: qText,
      options,
      correctOption: correct,
      explanation: sanitizePrompt(item?.explanation || '', 500),
      difficulty,
      topic: sanitizePrompt(item?.topic || fallbackTopic, 120) || fallbackTopic,
    });
  }

  return valid;
}

/**
 * Drafts MCQs via Sarthi AI (returns null if no live AI key is configured).
 */
async function draftMcqsViaAi({
  subjectName,
  targetYearLabel,
  difficulty = 'mixed',
  count = 5,
  focusNote = '',
  sourceText = '',
  existingQuestionTexts = [],
}) {
  const safeCount = Math.max(1, Math.min(Number(count) || 5, 15));
  const safeFocus = sanitizePrompt(focusNote, 200);
  const safeSource = String(sourceText || '').slice(0, 10000);
  const excludeList = existingQuestionTexts
    .slice(0, 35)
    .map((q, i) => `${i + 1}. ${sanitizePrompt(q, 140)}`)
    .join('\n');

  const depthGuide =
    targetYearLabel.includes('1st')
      ? '1st Year Foundational level (basic definitions, aims, ranks, safety rules).'
      : targetYearLabel.includes('2nd')
      ? '2nd Year B-Certificate level (applied procedures, weapon specs, map reading, drills).'
      : targetYearLabel.includes('3rd')
      ? '3rd Year C-Certificate level (tactical scenarios, leadership decisions, section battle drill, military history).'
      : 'DG NCC B & C Certificate standard.';

  const systemPrompt = [
    'You are Sarthi AI, the official DG NCC Army Wing academic question setter for Assam University Silchar.',
    'Return ONLY valid JSON with shape: { "questions": [ { "questionText": string, "options": [{"id":"A","text":string},{"id":"B","text":string},{"id":"C","text":string},{"id":"D","text":string}], "correctOption": "A"|"B"|"C"|"D", "difficulty": "easy"|"medium"|"hard", "topic": string, "explanation": string } ] }.',
    'Every question must have 4 distinct plausible options and a concise factual explanation.',
    'Never repeat or paraphrase any question in the exclusion list.',
  ].join(' ');

  const userPrompt = [
    `Subject: ${subjectName}`,
    `Cadet Level: ${depthGuide}`,
    `Difficulty Requested: ${difficulty === 'mixed' ? 'Balanced mix of easy, medium, and hard' : difficulty}`,
    `Count: ${safeCount}`,
    safeFocus ? `Admin Topic Focus: ${safeFocus}` : null,
    safeSource ? `Reference Study Material:\n${safeSource}` : 'Reference: Official DG NCC Army Wing Syllabus standards.',
    excludeList ? `Do NOT repeat these existing questions:\n${excludeList}` : null,
  ]
    .filter(Boolean)
    .join('\n\n');

  const routed = await routeAiJson({ preferredProvider: 'gemini', systemPrompt, userPrompt });
  if (!routed) return null;

  const validated = validateMcqBatch(
    routed.data,
    safeFocus || subjectName,
    difficulty === 'mixed' ? 'medium' : difficulty
  );
  if (validated.length === 0) return null;

  return { provider: routed.provider, questions: validated.slice(0, safeCount) };
}

/**
 * Generates or refines an NCC Event Operations Plan via Sarthi AI
 * (returns null if no live AI key is configured).
 */
async function draftEventPlanViaAi({
  eventName,
  category,
  promptType = 'comprehensive',
  customPrompt = '',
  currentPlan = null,
}) {
  const safeCustom = sanitizePrompt(customPrompt, 400);
  const compactPlan = currentPlan
    ? JSON.stringify(currentPlan).slice(0, 2500)
    : '';

  const systemPrompt = [
    'You are Sarthi AI, the Event Operations Co-Planner for AUS-NCC (3 Assam Bn & 62 Assam Bn, Assam University Silchar).',
    'Return ONLY valid JSON with shape: {',
    '  "eventTitle": string,',
    '  "activities": string[],',
    '  "logisticsItems": string[],',
    '  "taskSegments": [{ "segmentName": string, "leadRole": string, "volunteerCount": number, "responsibilities": string }],',
    '  "timeline": string[],',
    '  "dressCode": string,',
    '  "kitInstructions": string,',
    '  "refreshmentsPlan": string,',
    '  "contingencyPlan": string,',
    '  "replySummary": string',
    '}.',
  ].join(' ');

  const userPrompt = [
    `Event: ${sanitizePrompt(eventName, 120)} (${sanitizePrompt(category, 60)})`,
    `Focus: ${promptType}`,
    safeCustom ? `Admin Instruction: ${safeCustom}` : null,
    compactPlan ? `Current Plan to Refine:\n${compactPlan}` : null,
  ]
    .filter(Boolean)
    .join('\n\n');

  const routed = await routeAiJson({ preferredProvider: 'gemini', systemPrompt, userPrompt });
  if (!routed || !routed.data || typeof routed.data !== 'object') return null;

  return { provider: routed.provider, plan: routed.data };
}

module.exports = {
  sanitizePrompt,
  routeAiJson,
  validateMcqBatch,
  draftMcqsViaAi,
  draftEventPlanViaAi,
};
