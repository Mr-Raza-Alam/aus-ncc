const express = require('express');
const multer = require('multer');
const jwt = require('jsonwebtoken');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max for PDF forms
});

const Applicant = require('./models/applicant.model');
const selectionController = require('./selection.controller');
const {
  authenticate,
  requireSUOOrAbove,
  requireLeadOrCTO,
  requireServiceAccess,
  scopeToUnit,
} = require('../../shared/rbac');

/**
 * Middleware: Verify Candidate JWT
 */
async function authenticateApplicant(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Candidate session required. No token provided.',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.userType !== 'applicant') {
      return res.status(403).json({
        success: false,
        message: 'Candidate authentication required for this portal action.',
      });
    }

    const applicant = await Applicant.findById(decoded.id);
    if (!applicant) {
      return res.status(401).json({
        success: false,
        message: 'Candidate record not found or has been removed.',
      });
    }

    req.applicant = applicant;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired candidate session. Please login again.',
    });
  }
}

// -------------------------------------------------------------
// PUBLIC CANDIDATE & PORTAL ROUTES (1st-Year Applicants)
// -------------------------------------------------------------
router.get('/public-settings', selectionController.getPublicSettings);
router.post('/register/send-otp', selectionController.sendCandidateRegisterOtp);
router.post('/register', selectionController.registerCandidate);
router.post('/login', selectionController.loginCandidate);
router.post('/forgot-password/verify', selectionController.verifyCandidateForgotPassword);
router.post('/forgot-password', selectionController.resetCandidatePassword);

// -------------------------------------------------------------
// CANDIDATE AUTHENTICATED ROUTES
// -------------------------------------------------------------
router.post('/onboarding', authenticateApplicant, selectionController.completeCandidateOnboarding);
router.get('/me', authenticateApplicant, selectionController.getCandidateProfile);
router.post('/regimental-no', authenticateApplicant, selectionController.submitCadetRegimentalNo);

// -------------------------------------------------------------
// ADMIN / OFFICER COMMAND ROUTES
// -------------------------------------------------------------
// Overview & Metrics
router.get(
  '/overview',
  authenticate,
  requireSUOOrAbove,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.getSelectionOverview
);

// Applicants list & filtering
router.get(
  '/applicants',
  authenticate,
  requireSUOOrAbove,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.listApplicants
);

// Single score recording (R1, R2, R3)
router.post(
  '/applicants/:applicantId/score',
  authenticate,
  requireSUOOrAbove,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.saveScore
);

// Rapid batch scoring
router.post(
  '/scores/batch',
  authenticate,
  requireSUOOrAbove,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.batchSaveScores
);

// CTO Master Decision Table: Set Status (Selected / WL / Disqualified)
router.patch(
  '/applicants/:applicantId/status',
  authenticate,
  requireLeadOrCTO,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.updateStatus
);

// Bulk SUO & CTO Checkpoints (placed before parameterized :applicantId routes)
router.post(
  '/applicants/notify-status',
  authenticate,
  requireLeadOrCTO,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.notifyStatusEmails
);
router.patch(
  '/applicants/bulk-physical-form',
  authenticate,
  requireSUOOrAbove,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.bulkTogglePhysicalVerification
);
router.patch(
  '/applicants/bulk-forward-unit',
  authenticate,
  requireLeadOrCTO,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.bulkToggleUnitForwarded
);

// SUO Checkpoint: Physical Form received at NCC Office
router.patch(
  '/applicants/:applicantId/physical-form',
  authenticate,
  requireSUOOrAbove,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.togglePhysicalVerification
);

// CTO / Admin Checkpoint: Forwarded Dossiers to 3 Assam Bn HQ
router.patch(
  '/applicants/:applicantId/forward-unit',
  authenticate,
  requireLeadOrCTO,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.toggleUnitForwarded
);

// Selection Settings (Vacancies, instructions, registration switch)
router.get(
  '/settings',
  authenticate,
  requireSUOOrAbove,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.getSettings
);
router.put(
  '/settings',
  authenticate,
  requireLeadOrCTO,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.updateSettings
);

// Upload official enrollment PDF form
router.post(
  '/settings/upload-form',
  authenticate,
  requireLeadOrCTO,
  requireServiceAccess('selection'),
  scopeToUnit,
  upload.single('formPdf'),
  selectionController.uploadEnrollmentPdf
);

// Export Master Merit List CSV
router.get(
  '/export-csv',
  authenticate,
  requireLeadOrCTO,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.exportMeritCsv
);

// -------------------------------------------------------------
// PIPELINE 2: RANK SELECTION & PROMOTION ROUTES (2nd-Year Cadets)
// -------------------------------------------------------------
router.get(
  '/rank-candidates',
  authenticate,
  requireSUOOrAbove,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.listRankCandidates
);

router.post(
  '/rank-candidates/sync',
  authenticate,
  requireLeadOrCTO,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.syncRankCandidates
);

router.post(
  '/rank-scores/batch',
  authenticate,
  requireSUOOrAbove,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.batchSaveRankScores
);

router.post(
  '/rank-allocations',
  authenticate,
  requireLeadOrCTO,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.saveRankAllocations
);

router.post(
  '/rank-promulgate',
  authenticate,
  requireLeadOrCTO,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.promulgateRankDecisions
);

// 3rd-Year Direct Unit Rank Allotment (SUO, JUO, CSM, CQMS, SGT)
router.get(
  '/third-year-ranks',
  authenticate,
  requireSUOOrAbove,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.listThirdYearRankCadets
);

router.post(
  '/third-year-ranks/promulgate',
  authenticate,
  requireLeadOrCTO,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.promulgateThirdYearRanks
);

router.put(
  '/pipeline2-settings',
  authenticate,
  requireLeadOrCTO,
  requireServiceAccess('selection'),
  scopeToUnit,
  selectionController.updatePipeline2Settings
);

module.exports = router;

