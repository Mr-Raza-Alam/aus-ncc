/**
 * Service 02 — Learning & Training Management
 * Complete Backend Test Suite
 * Tests all 7 service areas with correct function signatures
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const { connectDB } = require('../shared/db');
const learningService = require('../modules/learning/learning.service');
const { NCC_SUBJECTS, SUBJECT_CATEGORIES } = require('../modules/learning/models/subject.constants');

// ─── Test Helpers ───────────────────────────────────────────────────
let passCount = 0;
let failCount = 0;

function pass(label) {
  console.log(`  ✓ ${label}`);
  passCount++;
}

function fail(label, err) {
  console.error(`  ✗ ${label}`);
  console.error(`    Error: ${err.message || err}`);
  failCount++;
}

// ─── Main Test Runner ────────────────────────────────────────────────
async function runTests() {
  console.log('\n╔══════════════════════════════════════════════════════╗');
  console.log('║   SERVICE 02 — LEARNING MANAGEMENT TEST SUITE       ║');
  console.log('╚══════════════════════════════════════════════════════╝\n');

  await connectDB();

  const mockAdminId = new mongoose.Types.ObjectId();
  const mockCadetId = new mongoose.Types.ObjectId();
  const testUnit = '3AB';
  let createdResourceId = null;
  let createdQuestionId = null;
  let aiGeneratedQuestions = [];
  let createdTestId = null;
  let createdPYQId = null;

  // ─── TEST 1: Subjects Taxonomy ─────────────────────────────────────
  console.log('【TEST 1】 Subjects Taxonomy');
  try {
    const subjects = learningService.getSubjectsList();

    if (!Array.isArray(subjects)) throw new Error('getSubjectsList() must return an array');
    if (subjects.length === 0) throw new Error('Subjects list is empty');

    const commonSubjects = subjects.filter(s => s.category === 'common');
    const specialisedSubjects = subjects.filter(s => s.category === 'specialised');

    pass(`Loaded ${subjects.length} total NCC subjects`);
    pass(`Common subjects: ${commonSubjects.length} (${commonSubjects.map(s => s.code).join(', ')})`);
    pass(`Specialised subjects: ${specialisedSubjects.length} (${specialisedSubjects.map(s => s.code).join(', ')})`);

    if (commonSubjects.length < 5) throw new Error('Expected at least 5 common subjects');
    if (specialisedSubjects.length < 3) throw new Error('Expected at least 3 specialised subjects');
    pass('Taxonomy count validation passed');
  } catch (err) {
    fail('Taxonomy test', err);
  }

  // ─── TEST 2: Study Resource Management ────────────────────────────
  console.log('\n【TEST 2】 Study Resource Creation & Retrieval');
  try {
    // createResource(payload, user) — user is passed as 2nd arg
    const mockUser = { _id: mockAdminId };
    const resource = await learningService.createResource({
      title: 'DG NCC Handbook — Weapon Training (.22 Deluxe Rifle)',
      description: 'Stripping, assembling, safety precautions and aiming principles for .22 Deluxe Rifle.',
      subjectCode: 'WEAPON',
      category: 'common',
      topic: 'Weapon Handling & Safety',
      targetYear: 'all',
      targetCert: 'all',
      fileUrl: 'https://cdn.ausncc.in/docs/weapon_training_22.pdf',
      fileName: 'weapon_training_22.pdf',
      fileSize: 3355443,   // ← Number (bytes) as required by schema; 3.2 MB = 3,355,443 bytes
      fileType: 'pdf',
      unit: testUnit,
    }, mockUser);

    createdResourceId = resource._id;
    pass(`Resource created: "${resource.title}" (ID: ${resource._id})`);
    pass(`Subject resolved: ${resource.subjectName} (category: ${resource.category})`);

    // getResources({ unit, subjectCode }) — uses subjectCode not subject
    const resList = await learningService.getResources({ unit: testUnit, subjectCode: 'WEAPON' });
    if (!Array.isArray(resList) || resList.length === 0) throw new Error('Resource list empty after creation');
    pass(`Listed ${resList.length} resource(s) for subject WEAPON`);

    // updateResource
    const updated = await learningService.updateResource(createdResourceId, {
      topic: 'Weapon Handling, Safety & Firing Positions',
    }, mockUser);
    if (updated.topic !== 'Weapon Handling, Safety & Firing Positions') throw new Error('Update not reflected');
    pass(`Resource updated: topic changed successfully`);
  } catch (err) {
    fail('Resource management test', err);
  }

  // ─── TEST 3: Question Bank — Manual Creation ──────────────────────
  console.log('\n【TEST 3】 Manual Question Bank Entry');
  try {
    const mockUser = { _id: mockAdminId };
    // createQuestion(payload, user)
    const question = await learningService.createQuestion({
      questionText: 'What is the effective range of a .22 Deluxe Rifle used in NCC training?',
      options: [
        { id: 'A', text: '25 yards' },
        { id: 'B', text: '50 yards' },
        { id: 'C', text: '100 yards' },
        { id: 'D', text: '200 yards' },
      ],
      correctOption: 'A',
      explanation: 'The effective firing range of a .22 Deluxe rifle is 25 yards (maximum range approx. 1700 yards).',
      subjectCode: 'WEAPON',
      targetCert: 'B',
      difficulty: 'easy',
      marks: 2,
      unit: testUnit,
      topic: '.22 Deluxe Rifle',
    }, mockUser);

    createdQuestionId = question._id;
    pass(`Manual question created: "${question.questionText.substring(0, 50)}..."`);
    pass(`Subject: ${question.subjectName}, Correct: Option ${question.correctOption}, Marks: ${question.marks}`);
    pass(`Source: ${question.source}, Verified: ${question.isVerified}`);

    // getQuestions({ unit, subjectCode })
    const qResult = await learningService.getQuestions({ unit: testUnit, subjectCode: 'WEAPON' });
    if (!qResult.questions || qResult.questions.length === 0) throw new Error('Questions list empty after creation');
    pass(`Question bank listed: ${qResult.totalCount} question(s), page ${qResult.page}/${qResult.totalPages}`);
  } catch (err) {
    fail('Manual question creation test', err);
  }

  // ─── TEST 4: AI Question Generator ───────────────────────────────
  console.log('\n【TEST 4】 AI Question Generator (Authentic NCC Templates)');
  try {
    const mockUser = { _id: mockAdminId };
    // generateAIQuestions({ unit, subjectCode, targetCert, count, user })
    const aiResult = await learningService.generateAIQuestions({
      unit: testUnit,
      subjectCode: 'DRILL',
      targetCert: 'B',
      count: 3,
      user: mockUser,
    });

    if (!aiResult.generatedCount || aiResult.generatedCount === 0) throw new Error('AI generation returned 0 questions');
    if (!Array.isArray(aiResult.questions)) throw new Error('AI result.questions is not an array');

    aiGeneratedQuestions = aiResult.questions;
    pass(`AI generated ${aiResult.generatedCount} NCC Drill questions`);
    aiResult.questions.forEach((q, i) => {
      pass(`  Q${i + 1}: [${q.subjectCode}] "${q.questionText.substring(0, 50)}..." (Key: ${q.correctOption})`);
    });
    pass(`Message: "${aiResult.message}"`);

    // Also generate for NCC_GEN
    const aiResult2 = await learningService.generateAIQuestions({
      unit: testUnit,
      subjectCode: 'NCC_GEN',
      targetCert: 'both',
      count: 2,
      user: mockUser,
    });
    aiGeneratedQuestions = [...aiGeneratedQuestions, ...aiResult2.questions];
    pass(`AI also generated ${aiResult2.generatedCount} NCC General questions (total pool: ${aiGeneratedQuestions.length})`);
  } catch (err) {
    fail('AI question generator test', err);
  }

  // ─── TEST 5: Test Scheduling ──────────────────────────────────────
  console.log('\n【TEST 5】 Online Test Creation & Scheduling');
  try {
    const mockUser = { _id: mockAdminId };

    // Build questions array in the format createTest expects
    const questionObjects = [];
    if (createdQuestionId) {
      questionObjects.push({
        questionId: createdQuestionId,
        questionText: 'What is the effective range of a .22 Deluxe Rifle?',
        options: [
          { id: 'A', text: '25 yards' },
          { id: 'B', text: '50 yards' },
          { id: 'C', text: '100 yards' },
          { id: 'D', text: '200 yards' },
        ],
        correctOption: 'A',
        marks: 2,
        subjectCode: 'WEAPON',
        subjectName: 'Weapon Training (WT)',
      });
    }

    for (const q of aiGeneratedQuestions.slice(0, 3)) {
      questionObjects.push({
        questionId: q._id,
        questionText: q.questionText,
        options: q.options,
        correctOption: q.correctOption,
        marks: q.marks || 1,
        subjectCode: q.subjectCode,
        subjectName: q.subjectName,
      });
    }

    const test = await learningService.createTest({
      title: 'B-Certificate Unit Assessment 2026 — Internal Test 1',
      description: 'Mandatory internal online test for all 2nd year cadets of 3 Assam Bn NCC.',
      type: 'unit_test',
      targetYear: '2',
      targetCert: 'B',
      unit: testUnit,
      questions: questionObjects,
      durationMinutes: 30,
      totalMarks: questionObjects.reduce((sum, q) => sum + (q.marks || 1), 0),
      passPercentage: 50,
      startDate: new Date(Date.now() - 3600000).toISOString(),   // Started 1 hr ago
      endDate: new Date(Date.now() + 86400000).toISOString(),    // Closes tomorrow
      shuffleQuestions: true,
      shuffleOptions: true,
      maxTabSwitches: 3,
      autoSubmitOnExpiry: true,
      status: 'published',
    }, mockUser);

    createdTestId = test._id;
    pass(`Test created: "${test.title}"`);
    pass(`Type: ${test.type}, Target: Year ${test.targetYear}, Cert: ${test.targetCert}`);
    pass(`Questions: ${test.questions.length}, Total Marks: ${test.totalMarks}, Pass %: ${test.passPercentage}%`);
    pass(`Anti-Cheat: Shuffle Q=${test.antiCheat.shuffleQuestions}, Shuffle O=${test.antiCheat.shuffleOptions}, MaxTabSwitch=${test.antiCheat.maxTabSwitches}`);
    pass(`Schedule Active: ${test.schedule.isActive}`);

    // getTests
    const testsList = await learningService.getTests({ unit: testUnit, status: 'published' });
    if (!Array.isArray(testsList) || testsList.length === 0) throw new Error('No published tests found after creation');
    pass(`Test list: ${testsList.length} published test(s) found for unit ${testUnit}`);
  } catch (err) {
    fail('Test scheduling test', err);
  }

  // ─── TEST 6: Cadet Submission & Auto-Grading ──────────────────────
  console.log('\n【TEST 6】 Cadet Submission & Auto-Grading Engine');
  try {
    if (!createdTestId) throw new Error('No test created in TEST 5 — skipping submission test');

    // Find any real cadet in the DB for this unit
    const Cadet = require('../modules/users/cadet.model');
    let testCadet = await Cadet.findOne({ unit: testUnit }).select('+password').lean();

    if (!testCadet) {
      // No cadet in DB yet — insert one bypassing bcrypt by using insertOne (raw)
      const rawResult = await Cadet.collection.insertOne({
        name: 'Learning Test Cadet',
        regimentalNo: 'TEST-LEARN-001',
        unit: testUnit,
        year: 2,
        gender: 'SD',
        department: 'B.Sc Computer Science',
        email: 'test.cadet.learning@ausncc.test',
        phone: '0000000001',
        password: '$2b$10$dummyhashedpasswordfortest00000000000000000', // pre-hashed dummy
        enrolledAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      testCadet = await Cadet.findById(rawResult.insertedId).lean();
      pass(`Test cadet inserted raw: ${testCadet.name} (${testCadet.regimentalNo})`);
    } else {
      pass(`Using existing DB cadet: ${testCadet.name} (${testCadet.regimentalNo})`);
    }

    // Build answers — get the test to know question IDs
    const test = await learningService.getTestById(createdTestId);
    const answers = test.questions.map((q, i) => ({
      questionId: q.questionId || q._id,
      selectedOption: i === 0 ? q.correctOption : 'D', // First answer correct, rest wrong
    }));

    // submitTestAttempt(testId, { answers, cadetId, tabSwitchCount, submissionReason }, user)
    const result = await learningService.submitTestAttempt(
      createdTestId,
      {
        answers,
        cadetId: testCadet._id,
        tabSwitchCount: 1,
        submissionReason: 'cadet_submit',
      },
      { _id: testCadet._id }
    );

    pass(`Submission accepted. ID: ${result.submissionId}`);
    pass(`Score: ${result.totalScore}/${result.maxScore} (${result.percentage}%)`);
    pass(`Result: ${result.isPassed ? 'PASSED 🎖️' : 'FAILED — needs retry'}`);
    pass(`Tab switches recorded: ${result.tabSwitchCount}`);

    // getTestSubmissions(testId)
    const submissions = await learningService.getTestSubmissions(createdTestId);
    if (!Array.isArray(submissions) || submissions.length === 0) throw new Error('No submissions found after submitting');
    pass(`Gradebook: ${submissions.length} submission(s), top scorer: ${submissions[0].cadetName} (${submissions[0].totalScore}/${submissions[0].maxScore})`);
  } catch (err) {
    fail('Submission & grading test', err);
  }

  // ─── TEST 7: PYQ Hub ─────────────────────────────────────────────
  console.log('\n【TEST 7】 B & C Certificate PYQ Hub');
  try {
    const mockUser = { _id: mockAdminId };

    // createPYQ(payload, user) — uses examType not certificate
    const pyq = await learningService.createPYQ({
      title: 'NCC B-Certificate Exam — Common & Army Wing Specialised (NER Dte 2025)',
      examType: 'B',
      year: 2025,
      directorate: 'NER Directorate (North Eastern Region)',
      paperType: 'full_paper',
      questionPaperUrl: 'https://cdn.ausncc.in/pyq/b_cert_2025_ner.pdf',
      answerKeyUrl: 'https://cdn.ausncc.in/pyq/b_cert_2025_ner_key.pdf',
      totalMarks: 350,
      timeAllowedHours: 3,
      unit: testUnit,
    }, mockUser);

    createdPYQId = pyq._id;
    pass(`PYQ uploaded: "${pyq.title}"`);
    pass(`Exam type: ${pyq.examType}-Cert, Year: ${pyq.year}, Marks: ${pyq.totalMarks}, Duration: ${pyq.timeAllowedHours}h`);
    pass(`Directorate: ${pyq.directorate}`);

    // getPYQs
    const pyqList = await learningService.getPYQs({ unit: testUnit, examType: 'B' });
    if (!Array.isArray(pyqList) || pyqList.length === 0) throw new Error('PYQ list empty after upload');
    pass(`PYQ list: ${pyqList.length} B-Cert paper(s) available for cadets`);

    // incrementPYQDownload
    const updated = await learningService.incrementPYQDownload(createdPYQId);
    if (updated.downloadCount < 1) throw new Error('Download count not incremented');
    pass(`Download counter incremented: ${updated.downloadCount} download(s) tracked`);
  } catch (err) {
    fail('PYQ hub test', err);
  }

  // ─── TEST 8: Admin Overview Statistics ───────────────────────────
  console.log('\n【TEST 8】 Admin Learning Overview Dashboard Stats');
  try {
    const overview = await learningService.getLearningOverview(testUnit);
    if (typeof overview.totalResources !== 'number') throw new Error('totalResources missing');
    if (typeof overview.totalQuestions !== 'number') throw new Error('totalQuestions missing');
    if (typeof overview.activeTests !== 'number') throw new Error('activeTests missing');
    if (typeof overview.totalPYQs !== 'number') throw new Error('totalPYQs missing');

    pass(`Total Resources: ${overview.totalResources}`);
    pass(`Total Questions: ${overview.totalQuestions} (Common: ${overview.distribution.common}, Specialised: ${overview.distribution.specialised})`);
    pass(`B-Cert questions: ${overview.distribution.bCert}, C-Cert questions: ${overview.distribution.cCert}`);
    pass(`Active Tests: ${overview.activeTests}`);
    pass(`Total PYQs: ${overview.totalPYQs}`);
    pass(`Subjects in taxonomy: ${overview.subjectsCount}`);
  } catch (err) {
    fail('Overview stats test', err);
  }

  // ─── Cleanup Test Data ────────────────────────────────────────────
  console.log('\n【CLEANUP】 Removing test-only data from DB...');
  try {
    const mockUser = { _id: mockAdminId };
    if (createdResourceId) {
      await learningService.deleteResource(createdResourceId, mockUser);
      pass('Test resource cleaned up');
    }
    if (createdQuestionId) {
      await learningService.deleteQuestion(createdQuestionId, mockUser);
      pass('Test manual question cleaned up');
    }
    for (const q of aiGeneratedQuestions) {
      await learningService.deleteQuestion(q._id, mockUser);
    }
    pass(`${aiGeneratedQuestions.length} AI-generated test questions cleaned up`);
    if (createdTestId) {
      await learningService.deleteTest(createdTestId, mockUser);
      pass('Test record and submissions cleaned up');
    }
    if (createdPYQId) {
      await learningService.deletePYQ(createdPYQId, mockUser);
      pass('Test PYQ cleaned up');
    }
    // Remove the temp cadet (only if it was inserted by test)
    const Cadet = require('../modules/users/cadet.model');
    const deleted = await Cadet.deleteOne({ regimentalNo: 'TEST-LEARN-001', unit: testUnit });
    if (deleted.deletedCount > 0) pass('Temporary test cadet removed');
    else pass('No temp cadet to remove (used existing DB cadet)');
  } catch (err) {
    fail('Cleanup', err);
  }

  // ─── Final Report ─────────────────────────────────────────────────
  const total = passCount + failCount;
  console.log('\n╔══════════════════════════════════════════════════════╗');
  if (failCount === 0) {
    console.log(`║  ✅  ALL ${total} TESTS PASSED — SERVICE 02 BACKEND 100%  ║`);
  } else {
    console.log(`║  ⚠️  ${passCount}/${total} PASSED — ${failCount} FAILURE(S) FOUND        ║`);
  }
  console.log('╚══════════════════════════════════════════════════════╝\n');

  await mongoose.disconnect();
  console.log('DB disconnected cleanly.');
  process.exit(failCount > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Fatal test runner error:', err);
  mongoose.disconnect();
  process.exit(1);
});
