const express = require('express');
const router = express.Router();
const eventsController = require('./events.controller');
const {
  authenticate,
  requireLeadOrCTO,
  requireSUOOrAbove,
  scopeToUnit,
} = require('../../shared/rbac');

// ── Overview ─────────────────────────────────────────────────────────────────
router.get('/overview', authenticate, scopeToUnit, eventsController.getOverview);

// ── Camp Notices (Broadcast & Vacancies) ──────────────────────────────────────
router.get('/notices', authenticate, scopeToUnit, eventsController.listNotices);
router.post('/notices', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.createNotice);
router.get('/notices/:id', authenticate, scopeToUnit, eventsController.getNoticeDetails);
router.put('/notices/:id', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.updateNotice);
router.delete('/notices/:id', authenticate, requireLeadOrCTO, scopeToUnit, eventsController.deleteNotice);

// ── Cadet Application / Expression of Interest ───────────────────────────────
router.post('/notices/:id/apply', authenticate, scopeToUnit, eventsController.applyForCamp);
router.patch('/notices/:id/camp-form', authenticate, scopeToUnit, eventsController.markCampFormSubmitted);

// ── Admin Nomination Engine ──────────────────────────────────────────────────
router.post('/notices/:id/nominate', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.nominateCadets);

// ── Post-Camp Feedback & Verification ────────────────────────────────────────
router.post('/notices/:id/feedback', authenticate, scopeToUnit, eventsController.submitFeedback);
router.post('/notices/:id/verify-feedback/:cadetId', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.verifyFeedback);

// ── Past Camp Claims (Mid-Tenure Transition) ─────────────────────────────────
router.post('/claims', authenticate, scopeToUnit, eventsController.claimPastCamp);
router.get('/claims', authenticate, scopeToUnit, eventsController.listClaims);
router.post('/claims/:id/verify', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.verifyClaim);

// ── Master Unit Camp Ledger ──────────────────────────────────────────────────
router.get('/ledger', authenticate, scopeToUnit, eventsController.getLedger);

// ── Roll of Honour (Medals & Pride of AUS-NCC) ───────────────────────────────
router.get('/roll-of-honour', authenticate, scopeToUnit, eventsController.getRollOfHonour);

// ═══════════════════════════════════════════════════════════════════════════════
// ── Institutional Events & AI Planning Operations ────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════

// Shared Calendar (Camps + Institutional Events)
router.get('/calendar', authenticate, scopeToUnit, eventsController.getCalendar);

// Institutional Events Listing & Details
router.get('/institutional', authenticate, scopeToUnit, eventsController.listInstitutionalEvents);
router.get('/institutional/:id', authenticate, scopeToUnit, eventsController.getInstitutionalEventDetails);

// Event Planning & Broadcast (SUO Draft -> CTO Approve)
router.post('/institutional', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.createInstitutionalEventDraft);
router.put('/institutional/:id', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.updateInstitutionalEventDraft);
router.post('/institutional/:id/publish', authenticate, requireLeadOrCTO, scopeToUnit, eventsController.approveAndPublishEvent);
router.delete('/institutional/:id', authenticate, requireLeadOrCTO, scopeToUnit, eventsController.deleteInstitutionalEvent);

// Cadet Volunteering & Squad Duty Assignments
router.post('/institutional/:id/volunteer', authenticate, scopeToUnit, eventsController.volunteerForEvent);
router.post('/institutional/:id/nominate', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.nominateEventSquad);
router.put('/institutional/:id/roles', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.updateEventRoles);
router.put('/institutional/:id/reporting-time', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.setReportingTime);

// Morning Roll Call & Event Dossier (NAAC Archive)
router.post('/institutional/:id/attendance', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.markEventAttendance);
router.post('/institutional/:id/dossier', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.saveEventDossier);

// 2-Job AI Strategy & Execution Assistant
router.post('/ai-plan', authenticate, requireSUOOrAbove, scopeToUnit, eventsController.generateAIEventPlan);

module.exports = router;

