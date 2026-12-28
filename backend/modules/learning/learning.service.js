const crypto = require('crypto');
const mongoose = require('mongoose');
const LearningResource = require('./models/resource.model');
const LearningQuestion = require('./models/question.model');
const LearningTest = require('./models/test.model');
const LearningTestSubmission = require('./models/submission.model');
const LearningPYQ = require('./models/pyq.model');
const SyllabusSubject = require('./models/syllabusSubject.model');
const Cadet = require('../users/cadet.model');
const {
  NCC_SUBJECTS,
  SUBJECT_CATEGORIES,
  normalizeSubjectCode,
  getSubjectMatchCodes,
} = require('./models/subject.constants');
const { deleteFile, getPresignedUploadUrl, getPublicUrl } = require('../../shared/storage');
const { extractTextFromTopicPdfs, extractTextFromPdfUrl } = require('../../shared/pdfExtractor');
const { checkCandidatesRedundancy, findRedundantPairs } = require('../../shared/questionDedupe');
const { draftMcqsViaAi, routeAiJson, sanitizePrompt } = require('../../shared/ai');
const { logAudit } = require('../../shared/audit');

// ── 1. Overview & Taxonomy ──────────────────────────────────────────

async function getLearningOverview(unit = '3AB') {
  const totalResources = await LearningResource.countDocuments({ unit });
  const totalQuestions = await LearningQuestion.countDocuments({ unit });
  const activeTests = await LearningTest.countDocuments({ unit, status: 'published' });
  const totalPYQs = await LearningPYQ.countDocuments({ unit });

  const commonQuestions = await LearningQuestion.countDocuments({ unit, category: 'common' });
  const specialisedQuestions = await LearningQuestion.countDocuments({ unit, category: 'specialised' });

  const bCertQuestions = await LearningQuestion.countDocuments({ unit, targetCert: { $in: ['B', 'both'] } });
  const cCertQuestions = await LearningQuestion.countDocuments({ unit, targetCert: { $in: ['C', 'both'] } });

  return {
    unit,
    totalResources,
    totalQuestions,
    activeTests,
    totalPYQs,
    distribution: {
      common: commonQuestions,
      specialised: specialisedQuestions,
      bCert: bCertQuestions,
      cCert: cCertQuestions,
    },
    subjectsCount: NCC_SUBJECTS.length,
  };
}

function getSubjectsList() {
  return NCC_SUBJECTS;
}

// ── 2. Syllabus & Study Resources (19 Pre-Seeded Subjects + Legacy) ─

function yearSlug(targetYear = 'All Years') {
  const s = String(targetYear).toLowerCase();
  if (s.includes('1')) return '1st-year';
  if (s.includes('2')) return '2nd-year';
  if (s.includes('3')) return '3rd-year';
  return 'all-years';
}

function getCumulativeAllowedYears(targetYear) {
  if (!targetYear || targetYear === 'all' || targetYear === 'All Years') return null;
  const s = String(targetYear);
  if (s.includes('1')) return ['1st Year', 'All Years'];
  if (s.includes('2')) return ['1st Year', '2nd Year', 'All Years'];
  if (s.includes('3')) return ['1st Year', '2nd Year', '3rd Year', 'All Years'];
  return null;
}

async function getSyllabusSubjects({ category, targetYear, subjectCode } = {}) {
  const count = await SyllabusSubject.countDocuments();
  if (count === 0) {
    const { seedSyllabus } = require('../../seeds/seed-syllabus');
    await seedSyllabus(false);
  }

  const query = {};
  if (category && category !== 'all' && category !== 'All') {
    query.category = category.toLowerCase() === 'specialised' ? 'Specialised' : 'Common';
  }
  if (subjectCode && subjectCode !== 'all' && subjectCode !== 'All') {
    query.subjectCode = normalizeSubjectCode(subjectCode);
  }

  const subjects = await SyllabusSubject.find(query).sort({ order: 1 }).lean();

  return subjects.map((subj) => {
    const enrichedTopics = (subj.topics || []).map((t) => ({
      ...t,
      fileUrl: t.fileUrl || (t.r2Key ? getPublicUrl(t.r2Key) : null),
    }));

    const visibleTopics =
      targetYear && targetYear !== 'all' && targetYear !== 'All'
        ? enrichedTopics.filter((t) => t.targetYear === targetYear)
        : enrichedTopics;

    const uploadedTopics = visibleTopics.filter((t) => Boolean(t.r2Key));

    return {
      ...subj,
      topics: visibleTopics,
      allTopicsCount: enrichedTopics.length,
      uploadedCount: uploadedTopics.length,
      totalTopics: visibleTopics.length,
      primaryFileUrl: uploadedTopics[0]?.fileUrl || null,
    };
  });
}

async function createSyllabusUploadUrl({
  subjectCode,
  targetYear = 'All Years',
  fileName = 'notes.pdf',
  mimeType = 'application/pdf',
  fileSizeBytes = 0,
  fileHash,
  isHandbook = false,
}) {
  const canonicalCode = normalizeSubjectCode(subjectCode);
  const subject = await SyllabusSubject.findOne({ subjectCode: canonicalCode });
  if (!subject) {
    const err = new Error(`Subject "${subjectCode}" not found.`);
    err.statusCode = 404;
    throw err;
  }

  const isPdf =
    mimeType === 'application/pdf' ||
    String(fileName).toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    const err = new Error('Only PDF documents (.pdf) are allowed for syllabus study materials.');
    err.statusCode = 400;
    throw err;
  }

  const maxBytes =
    isHandbook || targetYear === 'All Years'
      ? 10 * 1024 * 1024
      : 5 * 1024 * 1024;
  if (Number(fileSizeBytes) > maxBytes) {
    const maxMb = maxBytes / (1024 * 1024);
    const err = new Error(`PDF exceeds the ${maxMb} MB size limit for this slot.`);
    err.statusCode = 400;
    throw err;
  }

  if (fileHash) {
    const duplicate = (subject.topics || []).find(
      (t) => t.r2Key && t.fileHash && t.fileHash === fileHash
    );
    if (duplicate) {
      const err = new Error(
        `Duplicate PDF detected: already uploaded under "${duplicate.title}".`
      );
      err.statusCode = 409;
      throw err;
    }
  }

  const r2Key = `learning/materials/${canonicalCode}/${yearSlug(targetYear)}/${crypto.randomUUID()}.pdf`;
  return getPresignedUploadUrl(r2Key, 'application/pdf', 120);
}

async function saveSyllabusTopicUpload(
  {
    subjectCode,
    topicCode,
    title,
    targetYear = 'All Years',
    r2Key,
    fileName,
    fileSizeKB = 0,
    fileHash = null,
    isCustom = false,
  },
  user
) {
  const canonicalCode = normalizeSubjectCode(subjectCode);
  const subject = await SyllabusSubject.findOne({ subjectCode: canonicalCode });
  if (!subject) {
    const err = new Error(`Subject "${subjectCode}" not found.`);
    err.statusCode = 404;
    throw err;
  }
  if (!r2Key) {
    const err = new Error('r2Key is required.');
    err.statusCode = 400;
    throw err;
  }

  const publicUrl = getPublicUrl(r2Key);
  const now = new Date();
  const idx = topicCode
    ? subject.topics.findIndex((t) => t.topicCode === topicCode)
    : -1;

  if (idx >= 0) {
    const existing = subject.topics[idx];
    if (existing.r2Key && existing.r2Key !== r2Key) {
      await deleteFile(existing.r2Key).catch(() => {});
    }
    subject.topics[idx].r2Key = r2Key;
    subject.topics[idx].fileUrl = publicUrl;
    subject.topics[idx].fileName = fileName || existing.fileName || 'study_notes.pdf';
    subject.topics[idx].fileSizeKB = Number(fileSizeKB) || 0;
    subject.topics[idx].fileHash = fileHash || null;
    subject.topics[idx].uploadedBy = user?._id || null;
    subject.topics[idx].updatedAt = now;
    if (existing.isCustom && title) subject.topics[idx].title = title.trim();
    if (existing.isCustom && targetYear) subject.topics[idx].targetYear = targetYear;
  } else {
    if (!title || !title.trim()) {
      const err = new Error('Topic title is required.');
      err.statusCode = 400;
      throw err;
    }
    const generatedCode =
      topicCode || `${canonicalCode}_C_${Date.now().toString(36).toUpperCase()}`;
    subject.topics.push({
      topicCode: generatedCode,
      title: title.trim(),
      targetYear,
      r2Key,
      fileUrl: publicUrl,
      fileName: fileName || 'study_notes.pdf',
      fileSizeKB: Number(fileSizeKB) || 0,
      fileHash: fileHash || null,
      isCustom: Boolean(isCustom || !topicCode),
      uploadedBy: user?._id || null,
      updatedAt: now,
    });
  }

  await subject.save();

  await logAudit({
    unit: 'SHARED',
    action: 'SYLLABUS_TOPIC_UPLOADED',
    entity: 'SyllabusSubject',
    entityId: subject._id,
    changedBy: user?._id,
    reason: `Uploaded PDF for ${subject.subjectName} (${title || topicCode})`,
  });

  return subject;
}

async function removeSyllabusTopicFile({ subjectCode, topicCode }, user) {
  const canonicalCode = normalizeSubjectCode(subjectCode);
  const subject = await SyllabusSubject.findOne({ subjectCode: canonicalCode });
  if (!subject) {
    const err = new Error('Subject not found.');
    err.statusCode = 404;
    throw err;
  }

  const idx = subject.topics.findIndex((t) => t.topicCode === topicCode);
  if (idx < 0) {
    const err = new Error('Topic slot not found.');
    err.statusCode = 404;
    throw err;
  }

  const slot = subject.topics[idx];
  if (slot.r2Key) {
    await deleteFile(slot.r2Key);
  }

  if (slot.isCustom) {
    subject.topics.splice(idx, 1);
  } else {
    subject.topics[idx].r2Key = null;
    subject.topics[idx].fileUrl = null;
    subject.topics[idx].fileName = null;
    subject.topics[idx].fileSizeKB = 0;
    subject.topics[idx].fileHash = null;
    subject.topics[idx].uploadedBy = null;
    subject.topics[idx].updatedAt = null;
  }

  await subject.save();

  await logAudit({
    unit: 'SHARED',
    action: 'SYLLABUS_TOPIC_REMOVED',
    entity: 'SyllabusSubject',
    entityId: subject._id,
    changedBy: user?._id,
    reason: `Removed PDF from ${subject.subjectName} (${slot.title})`,
  });

  return subject;
}

async function clearSubjectFiles({ subjectCode }, user) {
  const canonicalCode = normalizeSubjectCode(subjectCode);
  const subject = await SyllabusSubject.findOne({ subjectCode: canonicalCode });
  if (!subject) {
    const err = new Error('Subject not found.');
    err.statusCode = 404;
    throw err;
  }

  const keysToDelete = (subject.topics || [])
    .map((t) => t.r2Key)
    .filter(Boolean);

  if (keysToDelete.length > 0) {
    await Promise.all(keysToDelete.map((key) => deleteFile(key)));
  }

  subject.topics = (subject.topics || [])
    .filter((t) => !t.isCustom)
    .map((t) => ({
      topicCode: t.topicCode,
      title: t.title,
      targetYear: t.targetYear,
      r2Key: null,
      fileUrl: null,
      fileName: null,
      fileSizeKB: 0,
      fileHash: null,
      isCustom: false,
      uploadedBy: null,
      updatedAt: null,
    }));

  await subject.save();

  await logAudit({
    unit: 'SHARED',
    action: 'SYLLABUS_SUBJECT_CLEARED',
    entity: 'SyllabusSubject',
    entityId: subject._id,
    changedBy: user?._id,
    reason: `Cleared ${keysToDelete.length} PDF(s) for ${subject.subjectName}`,
  });

  return { success: true, clearedCount: keysToDelete.length, subject };
}

async function getResources({ unit = '3AB', category, subjectCode, targetYear, targetCert, resourceType, isMasterSyllabus, search }) {
  const query = { $or: [{ unit }, { unit: 'SHARED' }, { isMasterSyllabus: true }] };
  if (resourceType && resourceType !== 'all') query.resourceType = resourceType;
  if (isMasterSyllabus !== undefined) query.isMasterSyllabus = isMasterSyllabus === true || isMasterSyllabus === 'true';
  if (category && category !== 'all') query.category = category;
  if (subjectCode && subjectCode !== 'all') {
    query.subjectCode = { $in: getSubjectMatchCodes(subjectCode) };
  }

  const andClauses = [];
  if (targetCert && targetCert !== 'all') {
    andClauses.push({ $or: [{ targetCert: 'all' }, { targetCert }] });
  }
  if (targetYear && targetYear !== 'all') {
    const yr = String(targetYear).replace(/[^0-9]/g, '');
    const cleanYr = yr || String(targetYear);
    const cumulativeNumeric =
      cleanYr === '3' ? ['all', '1', '2', '3'] :
      cleanYr === '2' ? ['all', '1', '2'] :
      ['all', '1'];
    andClauses.push({ targetYear: { $in: cumulativeNumeric } });
  }
  if (search && search.trim()) {
    andClauses.push({
      $or: [
        { title: { $regex: search.trim(), $options: 'i' } },
        { topic: { $regex: search.trim(), $options: 'i' } },
        { subjectName: { $regex: search.trim(), $options: 'i' } },
      ],
    });
  }
  if (andClauses.length > 0) query.$and = andClauses;

  const legacyResources = await LearningResource.find(query).sort({ isMasterSyllabus: -1, createdAt: -1 }).lean();

  // If caller is specifically requesting only Master Syllabus cards, return those
  if (isMasterSyllabus === true || isMasterSyllabus === 'true' || resourceType === 'syllabus') {
    return legacyResources;
  }

  // Otherwise also include uploaded SyllabusSubject topic slots cumulatively by cadet year
  const subjFilter = {};
  if (category && category !== 'all') {
    subjFilter.category = category.toLowerCase() === 'specialised' ? 'Specialised' : 'Common';
  }
  if (subjectCode && subjectCode !== 'all') {
    subjFilter.subjectCode = normalizeSubjectCode(subjectCode);
  }

  const subjects = await SyllabusSubject.find(subjFilter).sort({ order: 1 }).lean();
  const allowedYears = getCumulativeAllowedYears(targetYear);
  const searchLower = search && search.trim() ? search.trim().toLowerCase() : '';

  const slotResources = [];
  for (const subj of subjects) {
    for (const t of subj.topics || []) {
      if (!t.r2Key) continue;
      if (allowedYears && !allowedYears.includes(t.targetYear)) continue;
      if (
        searchLower &&
        !t.title.toLowerCase().includes(searchLower) &&
        !subj.subjectName.toLowerCase().includes(searchLower)
      ) {
        continue;
      }

      const yrNum =
        t.targetYear === '1st Year' ? '1' :
        t.targetYear === '2nd Year' ? '2' :
        t.targetYear === '3rd Year' ? '3' : 'all';

      slotResources.push({
        _id: `${subj._id}_${t.topicCode}`,
        subjectCode: subj.subjectCode,
        subjectName: subj.subjectName,
        category: subj.category.toLowerCase(),
        title: t.title,
        topic: t.title,
        topicCode: t.topicCode,
        targetYear: yrNum,
        targetYearLabel: t.targetYear,
        targetCert: yrNum === '2' ? 'B' : yrNum === '3' ? 'C' : 'all',
        fileType: 'PDF',
        fileName: t.fileName || `${t.topicCode}.pdf`,
        fileSize: (t.fileSizeKB || 0) * 1024,
        fileUrl: t.fileUrl || getPublicUrl(t.r2Key),
        r2Key: t.r2Key,
        isMasterSyllabus: false,
        resourceType: 'study_material',
        createdAt: t.updatedAt || subj.updatedAt,
      });
    }
  }

  return [...legacyResources, ...slotResources];
}

async function createResource(payload, user) {
  const isSyllabus = Boolean(
    payload.isMasterSyllabus === true ||
    payload.resourceType === 'syllabus' ||
    payload.subjectCode === 'SYLLABUS' ||
    payload.category === 'syllabus'
  );

  // Match subject by code OR name
  const subject = NCC_SUBJECTS.find(
    (s) => s.code === payload.subjectCode || s.code === payload.subject || s.name === payload.subject
  );

  let cleanYear = payload.targetYear || payload.year || 'all';
  if (cleanYear.includes('1')) cleanYear = '1';
  else if (cleanYear.includes('2')) cleanYear = '2';
  else if (cleanYear.includes('3')) cleanYear = '3';
  else cleanYear = 'all';

  const resource = await LearningResource.create({
    unit: payload.unit || '3AB',
    title: payload.title.trim(),
    description: payload.description || '',
    resourceType: isSyllabus ? 'syllabus' : (payload.resourceType || 'study_material'),
    isMasterSyllabus: isSyllabus,
    category: isSyllabus ? 'syllabus' : (subject ? subject.category : payload.category || 'common'),
    subjectCode: isSyllabus ? (payload.subjectCode || 'SYLLABUS') : (subject ? subject.code : (payload.subjectCode || 'NCC_GEN')),
    subjectName: isSyllabus ? (payload.subjectName || 'DG NCC Official Syllabus') : (subject ? subject.name : (payload.subjectName || 'General Subject')),
    topic: payload.topic || (isSyllabus ? 'Revised Training Curriculum' : 'General Overview'),
    targetYear: cleanYear,
    targetCert: payload.targetCert || payload.cert || 'all',
    fileUrl: payload.fileUrl,
    fileName: payload.fileName || (isSyllabus ? 'dg_ncc_syllabus.pdf' : 'study_notes.pdf'),
    fileSize: Number(payload.fileSize) || 0,
    fileType: (payload.fileType || 'pdf').toLowerCase(),
    uploadedBy: user?._id,
  });

  await logAudit({
    unit: resource.unit,
    action: isSyllabus ? 'LEARNING_SYLLABUS_UPLOADED' : 'LEARNING_RESOURCE_CREATED',
    entity: 'LearningResource',
    entityId: resource._id,
    changedBy: user?._id,
    reason: isSyllabus
      ? `Uploaded Master Syllabus "${resource.title}" (${resource.targetCert}-Cert)`
      : `Uploaded study material "${resource.title}" under ${resource.subjectName}`,
  });

  return resource;
}

async function updateResource(id, payload, user) {
  const resource = await LearningResource.findById(id);
  if (!resource) {
    const err = new Error('Resource not found.');
    err.statusCode = 404;
    throw err;
  }

  if (payload.title !== undefined) resource.title = payload.title.trim();
  if (payload.description !== undefined) resource.description = payload.description;
  if (payload.topic !== undefined) resource.topic = payload.topic;
  if (payload.targetYear !== undefined) resource.targetYear = payload.targetYear;
  if (payload.targetCert !== undefined) resource.targetCert = payload.targetCert;
  if (payload.fileUrl !== undefined) resource.fileUrl = payload.fileUrl;
  if (payload.status !== undefined) resource.status = payload.status;

  await resource.save();
  return resource;
}

async function deleteResource(id, user) {
  const resource = await LearningResource.findById(id);
  if (!resource) {
    const err = new Error('Resource not found.');
    err.statusCode = 404;
    throw err;
  }

  await LearningResource.findByIdAndDelete(id);

  await logAudit({
    unit: resource.unit,
    action: 'LEARNING_RESOURCE_DELETED',
    entity: 'LearningResource',
    entityId: resource._id,
    changedBy: user?._id,
    reason: `Deleted study material "${resource.title}"`,
  });

  return { success: true, message: 'Resource removed successfully.' };
}

async function incrementResourceDownload(id) {
  return LearningResource.findByIdAndUpdate(
    id,
    { $inc: { downloadCount: 1 } },
    { new: true }
  );
}

// ── 3. Question Bank Management (Manual + AI) ───────────────────────

async function getQuestions({
  subjectCode,
  category,
  targetCert,
  targetYear,
  difficulty,
  search,
  page = 1,
  limit = 50,
}) {
  // Shared institutional Question Bank across 3AB and 62AB
  const query = {};
  if (subjectCode && subjectCode !== 'all' && subjectCode !== 'All') {
    const matchCodes = getSubjectMatchCodes(subjectCode);
    query.subjectCode = matchCodes.length > 1 ? { $in: matchCodes } : matchCodes[0];
  }
  if (category && category !== 'all') query.category = category;
  if (difficulty && difficulty !== 'all') query.difficulty = difficulty;

  const andConditions = [];
  if (targetCert && targetCert !== 'all') {
    andConditions.push({ $or: [{ targetCert: 'both' }, { targetCert }] });
  }
  if (targetYear && targetYear !== 'all') {
    andConditions.push({ $or: [{ targetYear: 'all' }, { targetYear: String(targetYear) }] });
  }
  if (search && search.trim()) {
    andConditions.push({
      $or: [
        { questionText: { $regex: search.trim(), $options: 'i' } },
        { topic: { $regex: search.trim(), $options: 'i' } },
        { explanation: { $regex: search.trim(), $options: 'i' } },
      ],
    });
  }
  if (andConditions.length > 0) {
    query.$and = andConditions;
  }

  const skip = (Number(page) - 1) * Number(limit);
  const [questions, totalCount] = await Promise.all([
    LearningQuestion.find(query).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)),
    LearningQuestion.countDocuments(query),
  ]);

  return {
    questions,
    totalCount,
    page: Number(page),
    totalPages: Math.ceil(totalCount / Number(limit)),
  };
}

async function createQuestion(payload, user) {
  const subject = NCC_SUBJECTS.find((s) => s.code === payload.subjectCode);

  const question = await LearningQuestion.create({
    unit: payload.unit || '3AB',
    subjectCode: payload.subjectCode,
    subjectName: subject ? subject.name : payload.subjectName || payload.subjectCode,
    category: subject ? subject.category : payload.category || 'common',
    topic: payload.topic || 'General',
    targetCert: payload.targetCert || 'both',
    targetYear: payload.targetYear || 'all',
    difficulty: payload.difficulty || 'medium',
    questionText: payload.questionText.trim(),
    options: payload.options,
    correctOption: payload.correctOption,
    explanation: payload.explanation || '',
    marks: payload.marks || 1,
    source: payload.source || 'manual',
    isVerified: true,
    createdBy: user?._id,
  });

  return question;
}

async function bulkCreateQuestions(questionsArray, user, unit = '3AB') {
  if (!Array.isArray(questionsArray) || questionsArray.length === 0) {
    const err = new Error('No questions provided in bulk array.');
    err.statusCode = 400;
    throw err;
  }

  const created = [];
  const errors = [];

  for (let i = 0; i < questionsArray.length; i++) {
    const q = questionsArray[i];
    try {
      if (!q.questionText) {
        errors.push(`Row ${i + 1}: Missing question text.`);
        continue;
      }

      // Format options from object or array or optionA/B/C/D fields
      let formattedOptions = [];
      if (Array.isArray(q.options) && q.options.length > 0) {
        formattedOptions = q.options;
      } else if (q.options && typeof q.options === 'object') {
        formattedOptions = ['A', 'B', 'C', 'D']
          .filter((k) => q.options[k] !== undefined)
          .map((k) => ({ id: k, text: String(q.options[k]).trim() }));
      } else if (q.optionA && q.optionB) {
        formattedOptions = [
          { id: 'A', text: String(q.optionA).trim() },
          { id: 'B', text: String(q.optionB).trim() },
          ...(q.optionC ? [{ id: 'C', text: String(q.optionC).trim() }] : []),
          ...(q.optionD ? [{ id: 'D', text: String(q.optionD).trim() }] : []),
        ];
      }

      if (formattedOptions.length < 2) {
        errors.push(`Row ${i + 1}: At least 2 options (A & B) are required.`);
        continue;
      }

      const subject = NCC_SUBJECTS.find(
        (s) => s.code === q.subjectCode || s.name.toLowerCase() === (q.subject || '').toLowerCase()
      ) || NCC_SUBJECTS[0];

      const doc = await LearningQuestion.create({
        unit: q.unit || unit || '3AB',
        subjectCode: subject.code,
        subjectName: subject.name,
        category: subject.category || 'common',
        topic: q.topic || 'General Topic',
        targetCert: q.targetCert || 'both',
        targetYear: q.targetYear || 'all',
        difficulty: (q.difficulty || 'medium').toLowerCase(),
        questionText: q.questionText.trim(),
        options: formattedOptions,
        correctOption: (q.correctOption || q.correctAnswer || 'A').toUpperCase(),
        explanation: q.explanation || '',
        marks: Number(q.marks) || 1,
        source: 'bulk_import',
        isVerified: true,
        createdBy: user?._id,
      });

      created.push(doc);
    } catch (e) {
      errors.push(`Row ${i + 1}: ${e.message}`);
    }
  }

  return {
    success: true,
    totalAttempted: questionsArray.length,
    createdCount: created.length,
    failedCount: errors.length,
    errors: errors.slice(0, 10),
    created,
  };
}

async function updateQuestion(id, payload, user) {
  const question = await LearningQuestion.findById(id);
  if (!question) {
    const err = new Error('Question not found.');
    err.statusCode = 404;
    throw err;
  }

  if (payload.questionText !== undefined) question.questionText = payload.questionText.trim();
  if (payload.options !== undefined) question.options = payload.options;
  if (payload.correctOption !== undefined) question.correctOption = payload.correctOption;
  if (payload.explanation !== undefined) question.explanation = payload.explanation;
  if (payload.difficulty !== undefined) question.difficulty = payload.difficulty;
  if (payload.topic !== undefined) question.topic = payload.topic;
  if (payload.targetCert !== undefined) question.targetCert = payload.targetCert;
  if (payload.marks !== undefined) question.marks = payload.marks;

  await question.save();
  return question;
}

async function bulkCreateQuestions(questionsArray, user, unit = '3AB') {
  if (!Array.isArray(questionsArray) || questionsArray.length === 0) {
    const err = new Error('No questions provided in bulk array.');
    err.statusCode = 400;
    throw err;
  }

  const created = [];
  const errors = [];

  for (let i = 0; i < questionsArray.length; i++) {
    const q = questionsArray[i];
    try {
      if (!q.questionText) {
        errors.push(`Row ${i + 1}: Missing question text.`);
        continue;
      }

      // Format options from object or array or optionA/B/C/D fields
      let formattedOptions = [];
      if (Array.isArray(q.options) && q.options.length > 0) {
        formattedOptions = q.options;
      } else if (q.options && typeof q.options === 'object') {
        formattedOptions = ['A', 'B', 'C', 'D']
          .filter((k) => q.options[k] !== undefined)
          .map((k) => ({ id: k, text: String(q.options[k]).trim() }));
      } else if (q.optionA && q.optionB) {
        formattedOptions = [
          { id: 'A', text: String(q.optionA).trim() },
          { id: 'B', text: String(q.optionB).trim() },
          ...(q.optionC ? [{ id: 'C', text: String(q.optionC).trim() }] : []),
          ...(q.optionD ? [{ id: 'D', text: String(q.optionD).trim() }] : []),
        ];
      }

      if (formattedOptions.length < 2) {
        errors.push(`Row ${i + 1}: At least 2 options (A & B) are required.`);
        continue;
      }

      const subject = NCC_SUBJECTS.find(
        (s) => s.code === q.subjectCode || s.name.toLowerCase() === (q.subject || '').toLowerCase()
      ) || NCC_SUBJECTS[0];

      const doc = await LearningQuestion.create({
        unit: q.unit || unit || '3AB',
        subjectCode: subject.code,
        subjectName: subject.name,
        category: subject.category || 'common',
        topic: q.topic || 'General Topic',
        targetCert: q.targetCert || 'both',
        targetYear: q.targetYear || 'all',
        difficulty: (q.difficulty || 'medium').toLowerCase(),
        questionText: q.questionText.trim(),
        options: formattedOptions,
        correctOption: (q.correctOption || q.correctAnswer || 'A').toUpperCase(),
        explanation: q.explanation || '',
        marks: Number(q.marks) || 1,
        source: 'bulk_import',
        isVerified: true,
        createdBy: user?._id,
      });

      created.push(doc);
    } catch (e) {
      errors.push(`Row ${i + 1}: ${e.message}`);
    }
  }

  return {
    success: true,
    totalAttempted: questionsArray.length,
    createdCount: created.length,
    failedCount: errors.length,
    errors: errors.slice(0, 10),
    created,
  };
}

async function deleteQuestion(id, user) {
  const question = await LearningQuestion.findById(id);
  if (!question) {
    const err = new Error('Question not found.');
    err.statusCode = 404;
    throw err;
  }

  await LearningQuestion.findByIdAndDelete(id);
  return { success: true, message: 'Question deleted successfully.' };
}

// ── AI Question Generator Knowledge Base ─────────────────────────────
// High-yield authentic DG NCC B & C Certificate question templates

const NCC_AI_KNOWLEDGE_POOL = [
  // NCC_GEN
  {
    subjectCode: 'NCC_GEN',
    topic: 'Motto & Aims',
    questionText: 'What is the official motto of the National Cadet Corps (NCC)?',
    options: [
      { id: 'A', text: 'Unity and Discipline' },
      { id: 'B', text: 'Duty and Devotion' },
      { id: 'C', text: 'Service Before Self' },
      { id: 'D', text: 'Courage and Valour' },
    ],
    correctOption: 'A',
    explanation: 'The motto of NCC is "Unity and Discipline" (एकता और अनुशासन), adopted on 23 Dec 1957.',
  },
  {
    subjectCode: 'NCC_GEN',
    topic: 'History & Organisation',
    questionText: 'In which year was the National Cadet Corps established in India under the NCC Act?',
    options: [
      { id: 'A', text: '1947' },
      { id: 'B', text: '1948' },
      { id: 'C', text: '1950' },
      { id: 'D', text: '1952' },
    ],
    correctOption: 'B',
    explanation: 'The NCC was raised under the National Cadet Corps Act XXXI of 1948 on 15 July 1948.',
  },
  {
    subjectCode: 'NCC_GEN',
    topic: 'Directorates & Hierarchy',
    questionText: 'What is the rank of the Director General of the National Cadet Corps (DG NCC)?',
    options: [
      { id: 'A', text: 'Major General' },
      { id: 'B', text: 'Lieutenant General' },
      { id: 'C', text: 'General' },
      { id: 'D', text: 'Brigadier' },
    ],
    correctOption: 'B',
    explanation: 'The DG NCC at Directorate General NCC Headquarters (New Delhi) holds the rank of Lieutenant General.',
  },

  // DRILL
  {
    subjectCode: 'DRILL',
    topic: 'Foot Drill Angles',
    questionText: 'In the Savdhan (Attention) position, what is the exact angle formed between the heels and toes of both feet?',
    options: [
      { id: 'A', text: '30 degrees' },
      { id: 'B', text: '45 degrees' },
      { id: 'C', text: '60 degrees' },
      { id: 'D', text: '90 degrees' },
    ],
    correctOption: 'A',
    explanation: 'In Savdhan, both heels are together on the same line, and toes are separated to form a 30-degree angle.',
  },
  {
    subjectCode: 'DRILL',
    topic: 'Marching Paces',
    questionText: 'What is the length of a normal pace in Quick Time (Tez Chal) for NCC cadets?',
    options: [
      { id: 'A', text: '24 inches' },
      { id: 'B', text: '30 inches' },
      { id: 'C', text: '33 inches' },
      { id: 'D', text: '40 inches' },
    ],
    correctOption: 'B',
    explanation: 'The standard step length in Tez Chal (Quick March) is 30 inches, taken at 120 paces per minute.',
  },
  {
    subjectCode: 'DRILL',
    topic: 'Saluting Protocol',
    questionText: 'How many paces before the inspecting dignitary should a cadet commence the National Salute / Guard of Honour salute?',
    options: [
      { id: 'A', text: '3 paces' },
      { id: 'B', text: '5 paces' },
      { id: 'C', text: '6 paces' },
      { id: 'D', text: '8 paces' },
    ],
    correctOption: 'C',
    explanation: 'In marching drill, salute to the right/left starts 6 paces before reaching the dignitary and is held for 6 paces.',
  },

  // WEAPON
  {
    subjectCode: 'WEAPON',
    topic: '.22 Deluxe Rifle',
    questionText: 'What is the effective range of a .22 Deluxe Rifle used in NCC firing trials?',
    options: [
      { id: 'A', text: '25 yards' },
      { id: 'B', text: '50 yards' },
      { id: 'C', text: '100 yards' },
      { id: 'D', text: '200 yards' },
    ],
    correctOption: 'A',
    explanation: 'The effective firing range of a .22 Deluxe rifle is 25 yards (maximum range approx. 1700 yards).',
  },
  {
    subjectCode: 'WEAPON',
    topic: '7.62mm SLR',
    questionText: 'What is the magazine capacity of a 7.62mm Self-Loading Rifle (SLR)?',
    options: [
      { id: 'A', text: '10 rounds' },
      { id: 'B', text: '20 rounds' },
      { id: 'C', text: '28 rounds' },
      { id: 'D', text: '30 rounds' },
    ],
    correctOption: 'B',
    explanation: 'The standard box magazine of a 7.62mm SLR holds 20 rounds of 7.62mm ammunition.',
  },
  {
    subjectCode: 'WEAPON',
    topic: 'Principles of Good Shooting',
    questionText: 'Which of the following represents the foundational rule of good marksmanship (The Golden Triangle)?',
    options: [
      { id: 'A', text: 'Good Hold, Good Aim, Good Trigger Operation' },
      { id: 'B', text: 'Fast Loading, Heavy Breathing, Quick Release' },
      { id: 'C', text: 'Single Eye Aiming, Muscle Relaxation, Quick Trigger' },
      { id: 'D', text: 'Firm Sight, Rapid Fire, Strong Body' },
    ],
    correctOption: 'A',
    explanation: 'The 3 cardinal principles of good shooting are: 1. Good Holding, 2. Good Aiming, 3. Good Trigger Operation (HAT: Hold, Aim, Trigger).',
  },

  // MAP_READING
  {
    subjectCode: 'MAP_READING',
    topic: 'Service Protractor',
    questionText: 'What are the physical dimensions of the standard Service Protractor Mark IV "A"?',
    options: [
      { id: 'A', text: '5 inches × 1.5 inches' },
      { id: 'B', text: '6 inches × 2 inches' },
      { id: 'C', text: '8 inches × 3 inches' },
      { id: 'D', text: '10 inches × 4 inches' },
    ],
    correctOption: 'B',
    explanation: 'The standard military Service Protractor Mark IV "A" measures exactly 6 inches in length and 2 inches in width.',
  },
  {
    subjectCode: 'MAP_READING',
    topic: 'Prismatic Compass',
    questionText: 'Which liquid is filled inside the Liquid Prismatic Compass Mark III to stabilize the magnetic dial?',
    options: [
      { id: 'A', text: 'Water' },
      { id: 'B', text: 'Mercury' },
      { id: 'C', text: 'Alcohol and distilled water mixture' },
      { id: 'D', text: 'Kerosene' },
    ],
    correctOption: 'C',
    explanation: 'A mixture of alcohol and distilled water (anti-freeze mixture) is used to dampen needle oscillations.',
  },
  {
    subjectCode: 'MAP_READING',
    topic: 'Grid Reference',
    questionText: 'In a 6-figure grid reference, what do the first 3 figures represent?',
    options: [
      { id: 'A', text: 'Eastings' },
      { id: 'B', text: 'Northings' },
      { id: 'C', text: 'Altitude' },
      { id: 'D', text: 'Scale distance' },
    ],
    correctOption: 'A',
    explanation: 'Grid references always follow the rule "Read Eastings first, then Northings" (L to R, then bottom to top).',
  },

  // FC_BC
  {
    subjectCode: 'FC_BC',
    topic: 'Judging Distance',
    questionText: 'How many standard methods of Judging Distance are taught in Field Craft?',
    options: [
      { id: 'A', text: '4 methods' },
      { id: 'B', text: '5 methods' },
      { id: 'C', text: '6 methods' },
      { id: 'D', text: '8 methods' },
    ],
    correctOption: 'C',
    explanation: 'The 6 methods are: Unit of Measure, Appearance, Section Average, Key Ranges, Halving, and Bracketing.',
  },
  {
    subjectCode: 'FC_BC',
    topic: 'Section Formations',
    questionText: 'Which section formation is ideal for crossing open ground under expected enemy front fire?',
    options: [
      { id: 'A', text: 'Single file' },
      { id: 'B', text: 'Extended Line' },
      { id: 'C', text: 'File formation' },
      { id: 'D', text: 'Spearhead' },
    ],
    correctOption: 'B',
    explanation: 'Extended Line formation provides maximum frontal fire and minimizes casualties from frontal automatic fire.',
  },

  // ARMED_FORCES
  {
    subjectCode: 'ARMED_FORCES',
    topic: 'Army Commands',
    questionText: 'How many operational and training commands are there in the Indian Army?',
    options: [
      { id: 'A', text: '5' },
      { id: 'B', text: '6' },
      { id: 'C', text: '7' },
      { id: 'D', text: '8' },
    ],
    correctOption: 'C',
    explanation: 'The Indian Army has 7 commands: 6 operational commands and 1 training command (ARTRAC at Shimla).',
  },
  {
    subjectCode: 'ARMED_FORCES',
    topic: 'Ranks & Badges',
    questionText: 'Which insignia is worn by a Subedar Major in the Junior Commissioned Officer (JCO) cadre?',
    options: [
      { id: 'A', text: 'Two stars with red & gold ribbon' },
      { id: 'B', text: 'One Ashoka Lion Emblem with red & gold ribbon' },
      { id: 'C', text: 'Three stars' },
      { id: 'D', text: 'Ashoka Lion with crossed swords' },
    ],
    correctOption: 'B',
    explanation: 'A Subedar Major wears the National Emblem (Ashoka Lion) with a 2-cm wide red and gold stripe ribbon on the shoulder strap.',
  },
];

async function checkQuestionBankRedundancy(subjectCode) {
  const query = {};
  if (subjectCode && subjectCode !== 'all' && subjectCode !== 'All') {
    const matchCodes = getSubjectMatchCodes(subjectCode);
    query.subjectCode = matchCodes.length > 1 ? { $in: matchCodes } : matchCodes[0];
  }
  const questions = await LearningQuestion.find(query)
    .select('_id questionText subjectCode difficulty')
    .sort({ createdAt: -1 })
    .lean();

  const pairs = findRedundantPairs(questions, 0.75);
  return {
    totalScanned: questions.length,
    redundantPairsCount: pairs.length,
    pairs: pairs.slice(0, 50),
  };
}

async function generateAIQuestions({
  unit = 'SHARED',
  resourceId,
  subjectCode = 'N',
  topic,
  topicCodes = [],
  targetCert = 'both',
  targetYear = 'all',
  count = 5,
  difficulty = 'mixed',
  focusNote = '',
  saveToBank = true,
  user,
}) {
  let sourceResource = null;
  if (resourceId) {
    sourceResource = await LearningResource.findById(resourceId);
    if (sourceResource) {
      subjectCode = sourceResource.subjectCode || subjectCode;
      topic = sourceResource.topic || sourceResource.title || topic;
      if (sourceResource.targetCert && sourceResource.targetCert !== 'all') {
        targetCert = sourceResource.targetCert;
      }
    }
  }

  const canonicalCode = normalizeSubjectCode(subjectCode) || 'N';
  const subject = NCC_SUBJECTS.find((s) => s.code === canonicalCode);
  const matchCodes = getSubjectMatchCodes(canonicalCode);

  // 1. Collect R2 Topic PDFs for this subject (if topicCodes provided)
  let topicItems = [];
  if (Array.isArray(topicCodes) && topicCodes.length > 0) {
    const sylSubj = await SyllabusSubject.findOne({ subjectCode: canonicalCode }).lean();
    if (sylSubj) {
      topicItems = (sylSubj.topics || [])
        .filter((t) => topicCodes.includes(t.topicCode) && t.r2Key)
        .map((t) => ({
          title: t.title,
          fileUrl: t.fileUrl || getPublicUrl(t.r2Key),
        }));
    }
  }

  // 2. Extract & clean PDF text (from R2 topic PDFs or legacy Master Syllabus PDF)
  let sourceText = '';
  let usedTitles = [];
  if (topicItems.length > 0) {
    const extracted = await extractTextFromTopicPdfs(topicItems, 10000);
    sourceText = extracted.combinedText;
    usedTitles = extracted.usedTitles;
  } else if (sourceResource?.fileUrl) {
    sourceText = await extractTextFromPdfUrl(sourceResource.fileUrl, 8000);
    if (sourceText) usedTitles = [sourceResource.title];
  }

  // 3. Fetch existing subject questions for duplicate avoidance & 0-token redundancy check
  const existingDocs = await LearningQuestion.find({
    subjectCode: matchCodes.length > 1 ? { $in: matchCodes } : matchCodes[0],
  })
    .select('_id questionText')
    .sort({ createdAt: -1 })
    .limit(150)
    .lean();

  const targetYearLabel =
    targetYear === '1' ? '1st Year' :
    targetYear === '2' ? '2nd Year (B-Cert)' :
    targetYear === '3' ? '3rd Year (C-Cert)' : 'All Years';

  const requestedCount = Math.max(1, Math.min(Number(count) || 5, 15));

  // 4. Call live Sarthi AI if configured, else fallback to curated local pool
  const aiResponse = await draftMcqsViaAi({
    subjectName: subject ? subject.name : canonicalCode,
    targetYearLabel,
    difficulty: (difficulty || 'mixed').toLowerCase(),
    count: requestedCount,
    focusNote: focusNote || topic || '',
    sourceText,
    existingQuestionTexts: existingDocs.map((d) => d.questionText),
  });

  let rawCandidates = [];
  let providerUsed = 'local_fallback';

  if (aiResponse && Array.isArray(aiResponse.questions) && aiResponse.questions.length > 0) {
    rawCandidates = aiResponse.questions;
    providerUsed = aiResponse.provider;
  } else {
    let candidatePool = NCC_AI_KNOWLEDGE_POOL.filter((q) => matchCodes.includes(q.subjectCode));
    if (candidatePool.length === 0) candidatePool = NCC_AI_KNOWLEDGE_POOL;
    rawCandidates = [...candidatePool]
      .sort(() => 0.5 - Math.random())
      .slice(0, requestedCount)
      .map((t) => ({
        ...t,
        difficulty: (difficulty && difficulty !== 'mixed' ? difficulty : 'medium').toLowerCase(),
      }));
  }

  // 5. Run 0-token redundancy check on candidates
  const { unique, flagged } = checkCandidatesRedundancy(rawCandidates, existingDocs, 0.75);
  const annotated = [...unique, ...flagged].map((c) => ({
    subjectCode: canonicalCode,
    subjectName: subject ? subject.name : 'NCC Study Topic',
    category: subject ? subject.category : 'common',
    topic: c.topic || usedTitles[0] || topic || 'General Topic',
    targetCert,
    targetYear: String(targetYear || 'all'),
    difficulty: c.difficulty || 'medium',
    questionText: c.questionText,
    options: c.options,
    correctOption: c.correctOption,
    explanation: c.explanation || '',
    marks: 1,
    source: topicItems.length > 0 || sourceResource ? 'ai_generated_from_resource' : 'ai_generated',
    resourceId: sourceResource ? sourceResource._id : null,
    resourceTitle: usedTitles.join(', ') || (sourceResource ? sourceResource.title : ''),
    isRedundant: Boolean(c.isRedundant),
    similarityPct: c.similarityPct || 0,
    similarTo: c.similarTo || null,
  }));

  if (!saveToBank) {
    return {
      generatedCount: annotated.length,
      uniqueCount: unique.length,
      redundantCount: flagged.length,
      provider: providerUsed,
      questions: annotated,
      message: `Drafted ${annotated.length} MCQs for preview (${flagged.length} near-duplicate flagged).`,
    };
  }

  // Save directly to Question Bank if saveToBank is true
  const toSave = unique.length > 0 ? annotated.filter((q) => !q.isRedundant) : annotated;
  const createdQuestions = [];
  for (const item of toSave) {
    const q = await LearningQuestion.create({
      unit: 'SHARED',
      subjectCode: item.subjectCode,
      subjectName: item.subjectName,
      category: item.category,
      topic: item.topic,
      targetCert: item.targetCert,
      targetYear: item.targetYear,
      difficulty: item.difficulty,
      questionText: item.questionText,
      options: item.options,
      correctOption: item.correctOption,
      explanation: item.explanation,
      marks: 1,
      source: item.source,
      resourceId: item.resourceId,
      resourceTitle: item.resourceTitle,
      isVerified: true,
      createdBy: user?._id,
    });
    createdQuestions.push(q);
  }

  return {
    generatedCount: createdQuestions.length,
    redundantSkipped: flagged.length,
    provider: providerUsed,
    questions: createdQuestions,
    message: `Added ${createdQuestions.length} verified MCQs to Question Bank${flagged.length ? ` (${flagged.length} duplicate skipped)` : ''}!`,
  };
}

// ── 4. Mock Tests & Scheduled Online Tests ──────────────────────────

async function getTests({ unit = '3AB', type, status, targetYear, targetCert }) {
  const query = { unit };
  if (type && type !== 'all') query.type = type;
  if (status && status !== 'all') query.status = status;
  if (targetYear && targetYear !== 'all') query.targetYear = String(targetYear);
  if (targetCert && targetCert !== 'all') {
    query.$or = [{ targetCert: 'both' }, { targetCert }];
  }

  return LearningTest.find(query).sort({ createdAt: -1 });
}

async function getTestById(testId) {
  const test = await LearningTest.findById(testId);
  if (!test) {
    const err = new Error('Test not found.');
    err.statusCode = 404;
    throw err;
  }

  return test;
}

// Shared helper to auto-pick questions respecting difficulty mix (used by createTest & Draft updateTest)
async function autoPickQuestions({ selectedCodes = [], targetCert = 'B', count = 20, difficultyMix }) {
  const safeCount = Math.max(1, Math.min(Number(count) || 20, 100));
  const certFilter = { targetCert: { $in: [targetCert || 'B', 'both', 'all'] } };

  const mix = difficultyMix || { easy: 40, medium: 40, hard: 20 };
  const easyPct = Number(mix.easy ?? 40);
  const medPct = Number(mix.medium ?? 40);
  const easyTarget = Math.round((safeCount * easyPct) / 100);
  const medTarget = Math.round((safeCount * medPct) / 100);
  const hardTarget = Math.max(0, safeCount - easyTarget - medTarget);

  const allMatchCodes = selectedCodes.flatMap((c) => getSubjectMatchCodes(c));
  const baseFilter = {
    ...(allMatchCodes.length > 0 ? { subjectCode: { $in: allMatchCodes } } : {}),
    ...certFilter,
  };

  const fullPool = await LearningQuestion.find(baseFilter).lean();
  const shuffled = [...fullPool].sort(() => 0.5 - Math.random());

  const collected = [];
  const usedIds = new Set();

  const pickByDiff = (diff, target) => {
    let picked = 0;
    for (const q of shuffled) {
      if (picked >= target || collected.length >= safeCount) break;
      if (!usedIds.has(String(q._id)) && (q.difficulty || 'medium').toLowerCase() === diff) {
        usedIds.add(String(q._id));
        collected.push(q);
        picked++;
      }
    }
  };

  pickByDiff('easy', easyTarget);
  pickByDiff('medium', medTarget);
  pickByDiff('hard', hardTarget);

  for (const q of shuffled) {
    if (collected.length >= safeCount) break;
    if (!usedIds.has(String(q._id))) {
      usedIds.add(String(q._id));
      collected.push(q);
    }
  }

  return collected.map((q) => ({
    questionId: q._id,
    questionText: q.questionText,
    options: q.options,
    correctOption: q.correctOption,
    marks: q.marks || 1,
    subjectCode: q.subjectCode,
    subjectName: q.subjectName,
  }));
}

async function createTest(payload, user) {
  let questionsData = [];

  // Determine selected subject codes and scope mode (supports CTO Sir's Multi-Subject Cluster Testing)
  let selectedCodes = [];
  if (Array.isArray(payload.subjectCodes) && payload.subjectCodes.length > 0) {
    selectedCodes = payload.subjectCodes.filter(Boolean);
  } else if (Array.isArray(payload.selectedSubjects) && payload.selectedSubjects.length > 0) {
    selectedCodes = payload.selectedSubjects.filter(Boolean);
  } else if (payload.subjectCode && payload.subjectCode !== 'all') {
    selectedCodes = [payload.subjectCode];
  }

  const scopeMode = payload.scopeMode || (selectedCodes.length > 1 ? 'cluster' : selectedCodes.length === 1 ? 'single' : 'full');

  // If questions array is passed directly (e.g., from Draft via Sarthi AI preview or Import CSV)
  if (Array.isArray(payload.questions) && payload.questions.length > 0) {
    questionsData = payload.questions;
    if (payload.saveQuestionsToBank !== false) {
      const candidateMatchCodes = selectedCodes.flatMap((c) => getSubjectMatchCodes(c));
      const existingDocs = await LearningQuestion.find(
        candidateMatchCodes.length > 0 ? { subjectCode: { $in: candidateMatchCodes } } : {}
      )
        .select('_id questionText')
        .limit(200)
        .lean();

      const { unique } = checkCandidatesRedundancy(payload.questions, existingDocs, 0.75);
      for (const item of unique) {
        if (item.questionId) continue;
        const canonical = normalizeSubjectCode(item.subjectCode || selectedCodes[0] || 'N') || 'N';
        const subj = NCC_SUBJECTS.find((s) => s.code === canonical);
        try {
          const saved = await LearningQuestion.create({
            unit: 'SHARED',
            subjectCode: canonical,
            subjectName: subj ? subj.name : item.subjectName || 'NCC Study Topic',
            category: subj ? subj.category : 'common',
            topic: item.topic || 'General',
            targetCert: payload.targetCert || 'both',
            targetYear: String(payload.targetYear || 'all'),
            difficulty: (item.difficulty || 'medium').toLowerCase(),
            questionText: String(item.questionText || '').trim(),
            options: item.options,
            correctOption: item.correctOption || 'A',
            explanation: item.explanation || '',
            marks: item.marks || 1,
            source: item.source || 'test_builder_import',
            isVerified: true,
            createdBy: user?._id,
          });
          item.questionId = saved._id;
        } catch {
          // non-blocking if a single item is invalid
        }
      }
    }
  } else if (Array.isArray(payload.questionIds) && payload.questionIds.length > 0) {
    const qDocs = await LearningQuestion.find({ _id: { $in: payload.questionIds } });
    questionsData = qDocs.map((q) => ({
      questionId: q._id,
      questionText: q.questionText,
      options: q.options,
      correctOption: q.correctOption,
      marks: q.marks || 1,
      subjectCode: q.subjectCode,
      subjectName: q.subjectName,
    }));
  } else if (payload.autoPopulateCount || payload.autoCount) {
    questionsData = await autoPickQuestions({
      selectedCodes,
      targetCert: payload.targetCert || 'B',
      count: payload.autoPopulateCount || payload.autoCount,
      difficultyMix: payload.difficultyMix,
    });
  }

  const totalCalculatedMarks = questionsData.reduce((acc, q) => acc + (q.marks || 1), 0);
  const testType = payload.type === 'mock_test' ? 'mock' : (payload.type || 'unit_test');
  const duration = Number(payload.durationMinutes) || Number(payload.duration) || 60;
  const passPercent = Number(payload.passPercentage) || Number(payload.passPercent) || 50;

  const antiCheatSettings = {
    shuffleQuestions: payload.antiCheat?.shuffleQuestions ?? payload.shuffleQuestions ?? true,
    shuffleOptions: payload.antiCheat?.shuffleOptions ?? payload.shuffleOptions ?? true,
    maxTabSwitches: Number(payload.antiCheat?.maxTabSwitches ?? payload.maxTabSwitches ?? 3),
    autoSubmitOnExpiry: payload.antiCheat?.autoSubmitOnExpiry ?? payload.autoSubmitOnExpiry ?? true,
  };

  // Determine descriptive subject name
  let testSubjectName = 'Full Syllabus (Combined)';
  if (selectedCodes.length > 1) {
    const subjectNames = selectedCodes
      .map((code) => {
        const s = NCC_SUBJECTS.find((sub) => sub.code === code);
        return s ? s.name : code;
      })
      .filter(Boolean);
    testSubjectName = `Modular Cluster: ${subjectNames.join(', ')}`;
  } else if (selectedCodes.length === 1) {
    const s = NCC_SUBJECTS.find((sub) => sub.code === selectedCodes[0]);
    testSubjectName = s ? s.name : selectedCodes[0];
  }

  const test = await LearningTest.create({
    unit: payload.unit || '3AB',
    title: payload.title.trim(),
    description: payload.description || '',
    type: testType,
    targetYear: String(payload.targetYear || '2'),
    targetCert: payload.targetCert || 'B',
    subjectCode: selectedCodes.length === 1 ? selectedCodes[0] : (selectedCodes.length > 1 ? 'cluster' : 'all'),
    subjectCodes: selectedCodes,
    scopeMode,
    subjectName: testSubjectName,
    durationMinutes: duration,
    totalMarks: totalCalculatedMarks > 0 ? totalCalculatedMarks : (Number(payload.totalMarks) || 50),
    passPercentage: passPercent,
    schedule: {
      startDate: payload.startDate ? new Date(payload.startDate) : new Date(),
      endDate: payload.endDate ? new Date(payload.endDate) : new Date(Date.now() + 7 * 86400000),
      isActive: payload.isActive !== false,
    },
    questions: questionsData,
    antiCheat: antiCheatSettings,
    status: payload.status || 'published',
    createdBy: user?._id,
  });

  await logAudit({
    unit: test.unit,
    action: 'LEARNING_TEST_CREATED',
    entity: 'LearningTest',
    entityId: test._id,
    changedBy: user?._id,
    reason: `Created ${test.type} "${test.title}" with ${questionsData.length} questions`,
  });

  return test;
}

async function updateTest(testId, payload, user) {
  const test = await LearningTest.findById(testId);
  if (!test) {
    const err = new Error('Test not found.');
    err.statusCode = 404;
    throw err;
  }

  const wasDraft = test.status === 'draft';

  if (payload.title !== undefined) test.title = payload.title.trim();
  if (payload.description !== undefined) test.description = payload.description;
  if (payload.type !== undefined) test.type = payload.type;
  if (payload.targetYear !== undefined) test.targetYear = payload.targetYear;
  if (payload.targetCert !== undefined) test.targetCert = payload.targetCert;
  if (payload.subjectCode !== undefined) test.subjectCode = payload.subjectCode;
  if (payload.subjectCodes !== undefined) test.subjectCodes = payload.subjectCodes;
  if (payload.subjectName !== undefined) test.subjectName = payload.subjectName;
  if (payload.durationMinutes !== undefined) test.durationMinutes = Number(payload.durationMinutes);
  if (payload.passPercentage !== undefined) test.passPercentage = Number(payload.passPercentage);
  if (payload.status !== undefined) test.status = payload.status;
  if (payload.antiCheat) {
    test.antiCheat = { ...(test.antiCheat?.toObject ? test.antiCheat.toObject() : test.antiCheat), ...payload.antiCheat };
  }
  if (payload.schedule) {
    if (payload.schedule.startDate) test.schedule.startDate = new Date(payload.schedule.startDate);
    if (payload.schedule.endDate) test.schedule.endDate = new Date(payload.schedule.endDate);
    if (payload.schedule.isActive !== undefined) test.schedule.isActive = Boolean(payload.schedule.isActive);
  }

  // Only allow rebuilding questions while the test is still a Draft (protect published scores)
  if (wasDraft) {
    const selectedCodes = Array.isArray(payload.subjectCodes)
      ? payload.subjectCodes.filter(Boolean)
      : (test.subjectCodes && test.subjectCodes.length > 0
        ? test.subjectCodes
        : (test.subjectCode && test.subjectCode !== 'all' && test.subjectCode !== 'cluster' ? [test.subjectCode] : []));

    if (Array.isArray(payload.questions) && payload.questions.length > 0) {
      test.questions = payload.questions;
      test.totalMarks = payload.questions.reduce((acc, q) => acc + (q.marks || 1), 0);
    } else if (Array.isArray(payload.questionIds) && payload.questionIds.length > 0) {
      const qDocs = await LearningQuestion.find({ _id: { $in: payload.questionIds } });
      test.questions = qDocs.map((q) => ({
        questionId: q._id,
        questionText: q.questionText,
        options: q.options,
        correctOption: q.correctOption,
        marks: q.marks || 1,
        subjectCode: q.subjectCode,
        subjectName: q.subjectName,
      }));
      test.totalMarks = test.questions.reduce((acc, q) => acc + (q.marks || 1), 0);
    } else if (payload.autoPopulateCount || payload.autoCount) {
      test.questions = await autoPickQuestions({
        selectedCodes,
        targetCert: payload.targetCert || test.targetCert || 'B',
        count: payload.autoPopulateCount || payload.autoCount,
        difficultyMix: payload.difficultyMix,
      });
      test.totalMarks = test.questions.reduce((acc, q) => acc + (q.marks || 1), 0);
    }
  }

  await test.save();
  return test;
}

async function deleteTest(testId, user) {
  const test = await LearningTest.findById(testId);
  if (!test) {
    const err = new Error('Test not found.');
    err.statusCode = 404;
    throw err;
  }

  await LearningTest.findByIdAndDelete(testId);
  await LearningTestSubmission.deleteMany({ testId });

  await logAudit({
    unit: test.unit,
    action: 'LEARNING_TEST_DELETED',
    entity: 'LearningTest',
    entityId: test._id,
    changedBy: user?._id,
    reason: `Deleted test "${test.title}" and associated submissions`,
  });

  return { success: true, message: 'Test and submissions deleted.' };
}

async function getTestSubmissions(testId) {
  return LearningTestSubmission.find({ testId }).sort({ totalScore: -1, submittedAt: 1 });
}

/**
 * Cadet Portal: Returns Assessment Tests (own unit, year-matched) + Mock Tests (24x7 shared, year-matched)
 * plus the cadet's own completed submissions.
 */
async function getCadetTests(user) {
  const cadetYear = String(user?.year || '2');
  const cadetUnit = user?.unit || '3AB';
  const cadetId = user?._id;

  const yearMatch = { targetYear: { $in: ['all', cadetYear] } };

  const [assessments, mocks, submissions] = await Promise.all([
    LearningTest.find({
      unit: cadetUnit,
      status: 'published',
      type: { $in: ['unit_test', 'cert_exam'] },
      ...yearMatch,
    })
      .select('title description type targetYear targetCert scopeMode subjectCode subjectCodes subjectName durationMinutes totalMarks passPercentage schedule questions antiCheat status unit createdAt')
      .sort({ createdAt: -1 })
      .lean(),
    LearningTest.find({
      status: 'published',
      type: { $in: ['mock', 'mock_test'] },
      ...yearMatch,
    })
      .select('title description type targetYear targetCert scopeMode subjectCode subjectCodes subjectName durationMinutes totalMarks passPercentage schedule questions antiCheat status unit createdAt')
      .sort({ createdAt: -1 })
      .lean(),
    cadetId
      ? LearningTestSubmission.find({ cadetId })
          .sort({ submittedAt: -1 })
          .lean()
      : [],
  ]);

  // Attach attempt summary per test; hide correctOption in listing payload
  const subByTest = new Map();
  submissions.forEach((s) => {
    const k = String(s.testId);
    if (!subByTest.has(k)) subByTest.set(k, []);
    subByTest.get(k).push(s);
  });

  const shapeCard = (t) => {
    const attempts = subByTest.get(String(t._id)) || [];
    const latest = attempts[0] || null;
    return {
      _id: t._id,
      title: t.title,
      description: t.description || '',
      type: t.type,
      targetYear: t.targetYear,
      subjectName: t.subjectName,
      durationMinutes: t.durationMinutes || 30,
      totalMarks: t.totalMarks || (t.questions?.length || 0),
      passPercentage: t.passPercentage || 50,
      questionCount: Array.isArray(t.questions) ? t.questions.length : 0,
      schedule: t.schedule || {},
      attemptCount: attempts.length,
      latestSubmission: latest
        ? {
            _id: latest._id,
            totalScore: latest.totalScore,
            maxScore: latest.maxScore,
            percentage: latest.percentage,
            isPassed: latest.isPassed,
            submittedAt: latest.submittedAt,
          }
        : null,
    };
  };

  return {
    assessments: assessments.map(shapeCard),
    mocks: mocks.map(shapeCard),
  };
}

/**
 * Cadet Portal: Returns all completed test submissions for the logged-in cadet with full review data.
 */
async function getMyTestSubmissions(user) {
  const cadetId = user?._id;
  if (!cadetId) return [];

  const submissions = await LearningTestSubmission.find({ cadetId })
    .sort({ submittedAt: -1 })
    .lean();

  if (submissions.length === 0) return [];

  const testIds = [...new Set(submissions.map((s) => String(s.testId)))];
  const tests = await LearningTest.find({ _id: { $in: testIds } })
    .select('title type scopeMode subjectCode subjectCodes subjectName totalMarks passPercentage durationMinutes questions createdAt')
    .lean();
  const testMap = new Map(tests.map((t) => [String(t._id), t]));

  return submissions.map((s) => {
    const test = testMap.get(String(s.testId));
    return {
      _id: s._id,
      testId: s.testId,
      testTitle: test?.title || 'Deleted Test',
      testType: test?.type || 'unit_test',
      scopeMode: test?.scopeMode || null,
      subjectCode: test?.subjectCode || null,
      subjectCodes: test?.subjectCodes || [],
      subjectName: test?.subjectName || 'Combined',
      totalScore: s.totalScore,
      maxScore: s.maxScore,
      percentage: s.percentage,
      isPassed: s.isPassed,
      submittedAt: s.submittedAt,
      answers: s.answers || [],
      questions: test?.questions || [],
    };
  });
}

/**
 * On-demand Sarthi AI explanation for a single wrong MCQ (free-tier safe — only called on explicit click).
 */
async function explainQuestionViaSarthiAi({ questionText, options = [], correctOption, selectedOption, subjectName }) {
  const cleanQ = sanitizePrompt(questionText || '', 600);
  if (!cleanQ) {
    const err = new Error('Question text is required.');
    err.statusCode = 400;
    throw err;
  }

  const optsText = (Array.isArray(options) ? options : [])
    .map((o) => `${o.id}. ${sanitizePrompt(o.text || '', 200)}`)
    .join('\n');

  const systemPrompt =
    'You are Sarthi AI, an encouraging NCC exam tutor for Assam University Silchar cadets. ' +
    'Explain clearly in 2 to 3 short sentences why the correct option is right (and briefly clarify the mistake if selectedOption is given). ' +
    'Respond strictly as JSON: { "explanation": "..." }';

  const userPrompt = [
    subjectName ? `Subject: ${sanitizePrompt(subjectName, 80)}` : null,
    `Question: ${cleanQ}`,
    optsText ? `Options:\n${optsText}` : null,
    `Correct Option: ${sanitizePrompt(String(correctOption || ''), 10)}`,
    selectedOption ? `Cadet Selected: ${sanitizePrompt(String(selectedOption), 10)}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const routed = await routeAiJson({ preferredProvider: 'gemini', systemPrompt, userPrompt });
  const explanation =
    routed?.data?.explanation ||
    `Option ${correctOption} is the correct answer for this ${subjectName || 'NCC'} question. Review the corresponding syllabus topic notes in your Classroom tab for deeper clarity.`;

  return {
    provider: routed?.provider || 'fallback',
    explanation: String(explanation).trim(),
  };
}

async function submitTestAttempt(testId, { answers = [], cadetId, tabSwitchCount = 0, submissionReason = 'cadet_submit' }, user) {
  const test = await LearningTest.findById(testId);
  if (!test) {
    const err = new Error('Test not found.');
    err.statusCode = 404;
    throw err;
  }

  const cadet = await Cadet.findById(cadetId || user?._id);
  if (!cadet) {
    const err = new Error('Cadet record not found.');
    err.statusCode = 404;
    throw err;
  }

  // Calculate score by matching question key
  let totalScore = 0;
  const processedAnswers = [];

  test.questions.forEach((q) => {
    const given = answers.find((a) => String(a.questionId) === String(q._id) || String(a.questionId) === String(q.questionId));
    const selected = given ? given.selectedOption : null;
    const isCorrect = selected && selected === q.correctOption;
    const marksEarned = isCorrect ? (q.marks || 1) : 0;
    totalScore += marksEarned;

    processedAnswers.push({
      questionId: q.questionId || q._id,
      selectedOption: selected,
      isCorrect,
      marksAwarded: marksEarned,
    });
  });

  const percentage = test.totalMarks > 0 ? Math.round((totalScore / test.totalMarks) * 100) : 0;
  const isPassed = percentage >= (test.passPercentage || 50);

  const submission = await LearningTestSubmission.create({
    testId: test._id,
    cadetId: cadet._id,
    unit: test.unit,
    regimentalNo: cadet.regimentalNo,
    cadetName: cadet.name,
    year: cadet.year || 2,
    gender: cadet.gender || 'SD',
    department: cadet.department || 'Undergraduate Department',
    answers: processedAnswers,
    totalScore,
    maxScore: test.totalMarks,
    percentage,
    isPassed,
    tabSwitchCount: Number(tabSwitchCount) || 0,
    startedAt: new Date(Date.now() - (test.durationMinutes || 60) * 60000),
    submittedAt: new Date(),
    submissionReason,
  });

  return {
    submissionId: submission._id,
    totalScore,
    maxScore: test.totalMarks,
    percentage,
    isPassed,
    tabSwitchCount,
    submissionReason,
  };
}

// ── 5. B & C Certificate PYQ Hub ────────────────────────────────────

async function getPYQs({ unit = '3AB', examType, year, search }) {
  const query = { unit };
  if (examType && examType !== 'all') query.examType = examType;
  if (year && year !== 'all') query.year = Number(year);
  if (search && search.trim()) {
    query.$or = [
      { title: { $regex: search.trim(), $options: 'i' } },
      { directorate: { $regex: search.trim(), $options: 'i' } },
    ];
  }

  return LearningPYQ.find(query).sort({ year: -1, examType: 1 });
}

async function createPYQ(payload, user) {
  const pyq = await LearningPYQ.create({
    unit: payload.unit || '3AB',
    title: payload.title.trim(),
    examType: payload.examType || 'B',
    year: Number(payload.year) || new Date().getFullYear(),
    directorate: payload.directorate || 'NER Directorate (North Eastern Region)',
    paperType: payload.paperType || 'full_paper',
    questionPaperUrl: payload.questionPaperUrl || payload.paperUrl,
    answerKeyUrl: payload.answerKeyUrl || '',
    totalMarks: Number(payload.totalMarks) || 350,
    timeAllowedHours: payload.timeAllowedHours ? Number(payload.timeAllowedHours) : (payload.timeAllowed ? Number(payload.timeAllowed) : null),
    uploadedBy: user?._id,
  });

  await logAudit({
    unit: pyq.unit,
    action: 'LEARNING_PYQ_UPLOADED',
    entity: 'LearningPYQ',
    entityId: pyq._id,
    changedBy: user?._id,
    reason: `Uploaded ${pyq.examType}-Cert PYQ paper: "${pyq.title}" (${pyq.year})`,
  });

  return pyq;
}

async function updatePYQ(id, payload, user) {
  const pyq = await LearningPYQ.findById(id);
  if (!pyq) {
    const err = new Error('PYQ paper not found.');
    err.statusCode = 404;
    throw err;
  }

  if (payload.title !== undefined) pyq.title = payload.title.trim();
  if (payload.examType !== undefined) pyq.examType = payload.examType;
  if (payload.year !== undefined) pyq.year = Number(payload.year);
  if (payload.directorate !== undefined) pyq.directorate = payload.directorate;
  if (payload.questionPaperUrl !== undefined) pyq.questionPaperUrl = payload.questionPaperUrl;
  if (payload.answerKeyUrl !== undefined) pyq.answerKeyUrl = payload.answerKeyUrl;
  if (payload.totalMarks !== undefined) pyq.totalMarks = Number(payload.totalMarks) || 350;
  if (payload.timeAllowedHours !== undefined) {
    pyq.timeAllowedHours = payload.timeAllowedHours ? Number(payload.timeAllowedHours) : null;
  }

  await pyq.save();

  await logAudit({
    unit: pyq.unit,
    action: 'LEARNING_PYQ_UPDATED',
    entity: 'LearningPYQ',
    entityId: pyq._id,
    changedBy: user?._id,
    reason: `Updated PYQ paper: "${pyq.title}"`,
  });

  return pyq;
}

async function deletePYQ(id, user) {
  const pyq = await LearningPYQ.findById(id);
  if (!pyq) {
    const err = new Error('PYQ paper not found.');
    err.statusCode = 404;
    throw err;
  }

  await LearningPYQ.findByIdAndDelete(id);

  await logAudit({
    unit: pyq.unit,
    action: 'LEARNING_PYQ_DELETED',
    entity: 'LearningPYQ',
    entityId: pyq._id,
    changedBy: user?._id,
    reason: `Deleted PYQ paper "${pyq.title}"`,
  });

  return { success: true, message: 'PYQ paper deleted successfully.' };
}

async function incrementPYQDownload(id) {
  return LearningPYQ.findByIdAndUpdate(
    id,
    { $inc: { downloadCount: 1 } },
    { new: true }
  );
}

async function clearMyMockSubmissions(user) {
  const cadetId = user?._id;
  if (!cadetId) return { deletedCount: 0 };

  const mockTests = await LearningTest.find({
    type: { $in: ['mock', 'mock_test'] },
  })
    .select('_id')
    .lean();

  if (mockTests.length === 0) return { deletedCount: 0 };

  const mockIds = mockTests.map((t) => t._id);
  const res = await LearningTestSubmission.deleteMany({
    cadetId,
    testId: { $in: mockIds },
  });

  return { deletedCount: res.deletedCount || 0 };
}

module.exports = {
  getLearningOverview,
  getSubjectsList,
  // Syllabus Subjects & Presigned R2 Slots
  getSyllabusSubjects,
  createSyllabusUploadUrl,
  saveSyllabusTopicUpload,
  removeSyllabusTopicFile,
  clearSubjectFiles,
  // Resources
  getResources,
  createResource,
  updateResource,
  deleteResource,
  incrementResourceDownload,
  // Questions
  getQuestions,
  createQuestion,
  bulkCreateQuestions,
  updateQuestion,
  deleteQuestion,
  generateAIQuestions,
  checkQuestionBankRedundancy,
  // Tests
  getTests,
  getTestById,
  getCadetTests,
  getMyTestSubmissions,
  explainQuestionViaSarthiAi,
  createTest,
  updateTest,
  deleteTest,
  getTestSubmissions,
  submitTestAttempt,
  // PYQs
  getPYQs,
  createPYQ,
  updatePYQ,
  deletePYQ,
  incrementPYQDownload,
  clearMyMockSubmissions,
};

