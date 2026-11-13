const path = require('path');
const learningService = require('./learning.service');
const { uploadFile } = require('../../shared/storage');

// ── Overview & Subjects ─────────────────────────────────────────────

async function getOverview(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const data = await learningService.getLearningOverview(unit);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function getSubjects(req, res, next) {
  try {
    const data = learningService.getSubjectsList();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

// ── Resources ───────────────────────────────────────────────────────

async function listResources(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const { category, subjectCode, targetYear, targetCert, resourceType, isMasterSyllabus, search } = req.query;
    const data = await learningService.getResources({
      unit,
      category,
      subjectCode,
      targetYear,
      targetCert,
      resourceType,
      isMasterSyllabus,
      search,
    });
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

async function uploadResourceFile(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded.' });
    }
    const unit = req.effectiveUnit || '3AB';
    const originalName = req.file.originalname || 'document.pdf';
    const mimeType = req.file.mimetype || 'application/pdf';
    const size = req.file.size || 0;
    const ext = path.extname(originalName).replace('.', '').toLowerCase() || 'pdf';

    const timestamp = Date.now();
    const safeName = originalName.replace(/[^a-zA-Z0-9.-]/g, '_');
    const key = `learning/${unit}/${timestamp}_${safeName}`;

    const fileUrl = await uploadFile(req.file.buffer, key, mimeType);

    res.json({
      success: true,
      message: 'File uploaded successfully.',
      data: {
        fileUrl,
        fileName: originalName,
        fileSize: size,
        fileType: ext.toUpperCase(),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function createResource(req, res, next) {
  try {
    const unit = req.body.unit || req.effectiveUnit || '3AB';
    const data = await learningService.createResource({ ...req.body, unit }, req.user);
    res.status(201).json({
      success: true,
      message: 'Study resource uploaded successfully.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function updateResource(req, res, next) {
  try {
    const { id } = req.params;
    const data = await learningService.updateResource(id, req.body, req.user);
    res.json({
      success: true,
      message: 'Study resource updated.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function deleteResource(req, res, next) {
  try {
    const { id } = req.params;
    const result = await learningService.deleteResource(id, req.user);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function recordResourceDownload(req, res, next) {
  try {
    const { id } = req.params;
    const data = await learningService.incrementResourceDownload(id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

// ── Question Bank ───────────────────────────────────────────────────

async function listQuestions(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const { subjectCode, category, targetCert, targetYear, difficulty, search, page, limit } = req.query;
    const data = await learningService.getQuestions({
      unit,
      subjectCode,
      category,
      targetCert,
      targetYear,
      difficulty,
      search,
      page,
      limit,
    });
    res.json({
      success: true,
      data: data.questions,
      questions: data.questions,
      totalCount: data.totalCount,
      page: data.page,
      totalPages: data.totalPages,
    });
  } catch (err) {
    next(err);
  }
}

async function createQuestion(req, res, next) {
  try {
    const unit = req.body.unit || req.effectiveUnit || '3AB';
    const data = await learningService.createQuestion({ ...req.body, unit }, req.user);
    res.status(201).json({
      success: true,
      message: 'Question added to Question Bank.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function bulkCreateQuestions(req, res, next) {
  try {
    const unit = req.body.unit || req.effectiveUnit || '3AB';
    const questions = req.body.questions || req.body;
    const result = await learningService.bulkCreateQuestions(questions, req.user, unit);
    res.status(201).json({
      success: true,
      message: `Successfully imported ${result.createdCount} questions.`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function updateQuestion(req, res, next) {
  try {
    const { id } = req.params;
    const data = await learningService.updateQuestion(id, req.body, req.user);
    res.json({
      success: true,
      message: 'Question updated.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function deleteQuestion(req, res, next) {
  try {
    const { id } = req.params;
    const result = await learningService.deleteQuestion(id, req.user);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function generateAIQuestions(req, res, next) {
  try {
    const unit = req.body.unit || req.effectiveUnit || '3AB';
    const { subjectCode, topic, targetCert, count } = req.body;
    const result = await learningService.generateAIQuestions({
      unit,
      subjectCode,
      topic,
      targetCert,
      count,
      user: req.user,
    });
    res.status(201).json({
      success: true,
      message: result.message,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

// ── Tests & Submissions ─────────────────────────────────────────────

async function listTests(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const { type, status, targetYear, targetCert } = req.query;
    const data = await learningService.getTests({
      unit,
      type,
      status,
      targetYear,
      targetCert,
    });
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

async function getTestDetails(req, res, next) {
  try {
    const { testId } = req.params;
    const data = await learningService.getTestById(testId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function createTest(req, res, next) {
  try {
    const unit = req.body.unit || req.effectiveUnit || '3AB';
    const data = await learningService.createTest({ ...req.body, unit }, req.user);
    res.status(201).json({
      success: true,
      message: 'Test created and scheduled successfully.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function updateTest(req, res, next) {
  try {
    const { testId } = req.params;
    const data = await learningService.updateTest(testId, req.body, req.user);
    res.json({
      success: true,
      message: 'Test details updated.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function deleteTest(req, res, next) {
  try {
    const { testId } = req.params;
    const result = await learningService.deleteTest(testId, req.user);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function getTestGradebook(req, res, next) {
  try {
    const { testId } = req.params;
    const submissions = await learningService.getTestSubmissions(testId);
    const test = await learningService.getTestById(testId);
    res.json({
      success: true,
      data: {
        test,
        submissions,
        totalSubmissions: submissions.length,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function submitTest(req, res, next) {
  try {
    const { testId } = req.params;
    const result = await learningService.submitTestAttempt(testId, req.body, req.user);
    res.status(201).json({
      success: true,
      message: 'Test submitted and evaluated successfully!',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

// ── PYQ Papers ──────────────────────────────────────────────────────

async function listPYQs(req, res, next) {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const { examType, year, search } = req.query;
    const data = await learningService.getPYQs({ unit, examType, year, search });
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

async function createPYQ(req, res, next) {
  try {
    const unit = req.body.unit || req.effectiveUnit || '3AB';
    const data = await learningService.createPYQ({ ...req.body, unit }, req.user);
    res.status(201).json({
      success: true,
      message: 'PYQ board paper uploaded successfully.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function deletePYQ(req, res, next) {
  try {
    const { id } = req.params;
    const result = await learningService.deletePYQ(id, req.user);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function recordPYQDownload(req, res, next) {
  try {
    const { id } = req.params;
    const data = await learningService.incrementPYQDownload(id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getOverview,
  getSubjects,
  // Resources
  listResources,
  createResource,
  uploadResourceFile,
  updateResource,
  deleteResource,
  recordResourceDownload,
  // Questions
  listQuestions,
  createQuestion,
  bulkCreateQuestions,
  updateQuestion,
  deleteQuestion,
  generateAIQuestions,
  // Tests
  listTests,
  getTestDetails,
  createTest,
  updateTest,
  deleteTest,
  getTestGradebook,
  submitTest,
  // PYQs
  listPYQs,
  createPYQ,
  deletePYQ,
  recordPYQDownload,
};

