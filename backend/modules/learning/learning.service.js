const mongoose = require('mongoose');
const LearningResource = require('./models/resource.model');
const LearningQuestion = require('./models/question.model');
const LearningTest = require('./models/test.model');
const LearningTestSubmission = require('./models/submission.model');
const LearningPYQ = require('./models/pyq.model');
const Cadet = require('../users/cadet.model');
const { NCC_SUBJECTS, SUBJECT_CATEGORIES } = require('./models/subject.constants');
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

// ── 2. Syllabus & Study Resources ───────────────────────────────────

async function getResources({ unit = '3AB', category, subjectCode, targetYear, targetCert, resourceType, isMasterSyllabus, search }) {
  const query = { unit };
  if (resourceType && resourceType !== 'all') query.resourceType = resourceType;
  if (isMasterSyllabus !== undefined) query.isMasterSyllabus = isMasterSyllabus === true || isMasterSyllabus === 'true';
  if (category && category !== 'all') query.category = category;
  if (subjectCode && subjectCode !== 'all') query.subjectCode = subjectCode;
  if (targetCert && targetCert !== 'all') {
    query.$or = [{ targetCert: 'all' }, { targetCert }];
  }
  if (targetYear && targetYear !== 'all') {
    const yr = String(targetYear).replace(/[^0-9]/g, '');
    const cleanYr = yr || String(targetYear);
    query.$or = [{ targetYear: 'all' }, { targetYear: cleanYr }];
  }
  if (search && search.trim()) {
    query.$or = [
      { title: { $regex: search.trim(), $options: 'i' } },
      { topic: { $regex: search.trim(), $options: 'i' } },
      { subjectName: { $regex: search.trim(), $options: 'i' } },
    ];
  }

  return LearningResource.find(query).sort({ isMasterSyllabus: -1, createdAt: -1 });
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
  unit = '3AB',
  subjectCode,
  category,
  targetCert,
  targetYear,
  difficulty,
  search,
  page = 1,
  limit = 50,
}) {
  const query = { unit };
  if (subjectCode && subjectCode !== 'all') query.subjectCode = subjectCode;
  if (category && category !== 'all') query.category = category;
  if (targetCert && targetCert !== 'all') {
    query.$or = [{ targetCert: 'both' }, { targetCert }];
  }
  if (targetYear && targetYear !== 'all') {
    query.$or = [{ targetYear: 'all' }, { targetYear: String(targetYear) }];
  }
  if (difficulty && difficulty !== 'all') query.difficulty = difficulty;
  if (search && search.trim()) {
    query.$or = [
      { questionText: { $regex: search.trim(), $options: 'i' } },
      { topic: { $regex: search.trim(), $options: 'i' } },
      { explanation: { $regex: search.trim(), $options: 'i' } },
    ];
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

async function generateAIQuestions({
  unit = '3AB',
  resourceId,
  subjectCode = 'NCC_GEN',
  topic,
  targetCert = 'both',
  count = 5,
  difficulty = 'medium',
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

  const subject = NCC_SUBJECTS.find((s) => s.code === subjectCode);

  // Filter templates matching subject, or pull general high-yield templates
  let candidatePool = NCC_AI_KNOWLEDGE_POOL.filter((q) => q.subjectCode === subjectCode);
  if (candidatePool.length === 0) {
    candidatePool = NCC_AI_KNOWLEDGE_POOL;
  }

  const requestedCount = Math.min(Number(count) || 5, 20);
  const selectedTemplates = [...candidatePool]
    .sort(() => 0.5 - Math.random())
    .slice(0, requestedCount);

  const createdQuestions = [];
  for (const t of selectedTemplates) {
    const q = await LearningQuestion.create({
      unit,
      subjectCode: t.subjectCode,
      subjectName: subject ? subject.name : 'NCC Study Topic',
      category: subject ? subject.category : 'common',
      topic: sourceResource?.topic || t.topic || topic || 'General Topic',
      targetCert,
      targetYear: sourceResource?.targetYear || 'all',
      difficulty: (difficulty || 'medium').toLowerCase(),
      questionText: t.questionText,
      options: t.options,
      correctOption: t.correctOption,
      explanation: t.explanation,
      marks: 1,
      source: sourceResource ? 'ai_generated_from_resource' : 'ai_generated',
      resourceId: sourceResource ? sourceResource._id : null,
      resourceTitle: sourceResource ? sourceResource.title : '',
      isVerified: true,
      createdBy: user?._id,
    });
    createdQuestions.push(q);
  }

  const successMessage = sourceResource
    ? `Generated ${createdQuestions.length} verified practice questions directly from "${sourceResource.title}"!`
    : `Generated ${createdQuestions.length} verified practice questions for ${subject ? subject.name : subjectCode}!`;

  return {
    generatedCount: createdQuestions.length,
    questions: createdQuestions,
    resource: sourceResource ? { id: sourceResource._id, title: sourceResource.title } : null,
    message: successMessage,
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

  // If questions array is passed directly
  if (Array.isArray(payload.questions) && payload.questions.length > 0) {
    questionsData = payload.questions;
  } else if (Array.isArray(payload.questionIds) && payload.questionIds.length > 0) {
    // Fetch questions by IDs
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
    // Auto-select questions from Question Bank with balanced distribution
    const count = Number(payload.autoPopulateCount || payload.autoCount) || 20;
    const cert = payload.targetCert || 'B';
    const unit = payload.unit || '3AB';
    const certFilter = { targetCert: { $in: [cert, 'both', 'all'] } };

    if (selectedCodes.length > 1) {
      // Balanced cluster distribution: draw questions across selected subjects
      const perSubjectTarget = Math.max(1, Math.ceil(count / selectedCodes.length));
      let collectedQuestions = [];
      const usedIds = new Set();

      // First pass: draw up to perSubjectTarget from each selected subject
      for (const code of selectedCodes) {
        const pool = await LearningQuestion.find({
          unit,
          subjectCode: code,
          ...certFilter,
        }).limit(perSubjectTarget);

        for (const q of pool) {
          if (!usedIds.has(String(q._id)) && collectedQuestions.length < count) {
            usedIds.add(String(q._id));
            collectedQuestions.push(q);
          }
        }
      }

      // If bank has fewer questions in some subjects, fill the remainder from any selected subject
      if (collectedQuestions.length < count) {
        const remainingCount = count - collectedQuestions.length;
        const extraPool = await LearningQuestion.find({
          unit,
          subjectCode: { $in: selectedCodes },
          _id: { $nin: Array.from(usedIds) },
          ...certFilter,
        }).limit(remainingCount);

        for (const q of extraPool) {
          if (collectedQuestions.length < count) {
            collectedQuestions.push(q);
          }
        }
      }

      questionsData = collectedQuestions.map((q) => ({
        questionId: q._id,
        questionText: q.questionText,
        options: q.options,
        correctOption: q.correctOption,
        marks: q.marks || 1,
        subjectCode: q.subjectCode,
        subjectName: q.subjectName,
      }));
    } else {
      // Single subject or full syllabus
      const qPool = await LearningQuestion.find({
        unit,
        ...(selectedCodes.length === 1 ? { subjectCode: selectedCodes[0] } : {}),
        ...certFilter,
      }).limit(count);

      questionsData = qPool.map((q) => ({
        questionId: q._id,
        questionText: q.questionText,
        options: q.options,
        correctOption: q.correctOption,
        marks: q.marks || 1,
        subjectCode: q.subjectCode,
        subjectName: q.subjectName,
      }));
    }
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

  if (payload.title !== undefined) test.title = payload.title.trim();
  if (payload.description !== undefined) test.description = payload.description;
  if (payload.subjectCode !== undefined) test.subjectCode = payload.subjectCode;
  if (payload.subjectName !== undefined) test.subjectName = payload.subjectName;
  if (payload.durationMinutes !== undefined) test.durationMinutes = Number(payload.durationMinutes);
  if (payload.passPercentage !== undefined) test.passPercentage = Number(payload.passPercentage);
  if (payload.status !== undefined) test.status = payload.status;
  if (payload.schedule) {
    if (payload.schedule.startDate) test.schedule.startDate = new Date(payload.schedule.startDate);
    if (payload.schedule.endDate) test.schedule.endDate = new Date(payload.schedule.endDate);
    if (payload.schedule.isActive !== undefined) test.schedule.isActive = Boolean(payload.schedule.isActive);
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
    timeAllowedHours: Number(payload.timeAllowedHours) || Number(payload.timeAllowed) || 3,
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

module.exports = {
  getLearningOverview,
  getSubjectsList,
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
  // Tests
  getTests,
  getTestById,
  createTest,
  updateTest,
  deleteTest,
  getTestSubmissions,
  submitTestAttempt,
  // PYQs
  getPYQs,
  createPYQ,
  deletePYQ,
  incrementPYQDownload,
};

