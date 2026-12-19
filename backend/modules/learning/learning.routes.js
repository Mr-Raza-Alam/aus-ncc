const express = require('express');
const multer = require('multer');
const router = express.Router();
const learningController = require('./learning.controller');
const {
  authenticate,
  requireLeadOrCTO,
  requireSUOOrAbove,
  scopeToUnit,
} = require('../../shared/rbac');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max
});

// ── Overview & Subjects (Accessible to Cadets & Officers) ───────────
router.get('/overview', authenticate, scopeToUnit, learningController.getOverview);
router.get('/subjects', authenticate, learningController.getSubjects);

// ── Syllabus Subjects (19 Pre-Seeded Curriculum Slots + Presigned R2) ─
router.get('/syllabus-subjects', authenticate, learningController.listSyllabusSubjects);
router.post('/upload-url', authenticate, requireSUOOrAbove, learningController.createUploadUrl);
router.post('/syllabus-subjects/:subjectCode/topics/save', authenticate, requireSUOOrAbove, learningController.saveTopicUpload);
router.delete('/syllabus-subjects/:subjectCode/topics/:topicCode', authenticate, requireSUOOrAbove, learningController.removeTopicFile);
router.delete('/syllabus-subjects/:subjectCode/clear', authenticate, requireLeadOrCTO, learningController.clearSubjectFiles);

// ── Resources (Syllabus & Notes) ────────────────────────────────────
router.get('/resources', authenticate, scopeToUnit, learningController.listResources);
router.post('/resources', authenticate, requireSUOOrAbove, scopeToUnit, learningController.createResource);
router.post('/resources/upload-file', authenticate, requireSUOOrAbove, upload.single('file'), learningController.uploadResourceFile);
router.put('/resources/:id', authenticate, requireSUOOrAbove, scopeToUnit, learningController.updateResource);
router.delete('/resources/:id', authenticate, requireLeadOrCTO, scopeToUnit, learningController.deleteResource);
router.post('/resources/:id/download', authenticate, learningController.recordResourceDownload);

// ── Question Bank ───────────────────────────────────────────────────
router.get('/questions', authenticate, scopeToUnit, learningController.listQuestions);
router.get('/questions/redundancy', authenticate, requireSUOOrAbove, learningController.checkRedundancy);
router.post('/questions', authenticate, requireSUOOrAbove, scopeToUnit, learningController.createQuestion);
router.post('/questions/bulk', authenticate, requireSUOOrAbove, scopeToUnit, learningController.bulkCreateQuestions);
router.put('/questions/:id', authenticate, requireSUOOrAbove, scopeToUnit, learningController.updateQuestion);
router.delete('/questions/:id', authenticate, requireLeadOrCTO, scopeToUnit, learningController.deleteQuestion);
router.post('/questions/ai-generate', authenticate, requireSUOOrAbove, scopeToUnit, learningController.generateAIQuestions);

// ── Tests & Submissions ─────────────────────────────────────────────
router.get('/cadet/tests', authenticate, learningController.listCadetTests);
router.get('/my-submissions', authenticate, learningController.listMySubmissions);
router.post('/explain-question', authenticate, learningController.explainQuestion);
router.get('/tests', authenticate, scopeToUnit, learningController.listTests);
router.get('/tests/:testId', authenticate, scopeToUnit, learningController.getTestDetails);
router.post('/tests', authenticate, requireLeadOrCTO, scopeToUnit, learningController.createTest);
router.put('/tests/:testId', authenticate, requireLeadOrCTO, scopeToUnit, learningController.updateTest);
router.delete('/tests/:testId', authenticate, requireLeadOrCTO, scopeToUnit, learningController.deleteTest);
router.get('/tests/:testId/gradebook', authenticate, requireSUOOrAbove, scopeToUnit, learningController.getTestGradebook);
router.post('/tests/:testId/submit', authenticate, scopeToUnit, learningController.submitTest);

// ── B & C Certificate PYQ Hub ───────────────────────────────────────
router.get('/pyqs', authenticate, scopeToUnit, learningController.listPYQs);
router.post('/pyqs', authenticate, requireLeadOrCTO, scopeToUnit, learningController.createPYQ);
router.delete('/pyqs/:id', authenticate, requireLeadOrCTO, scopeToUnit, learningController.deletePYQ);
router.post('/pyqs/:id/download', authenticate, learningController.recordPYQDownload);

module.exports = router;

