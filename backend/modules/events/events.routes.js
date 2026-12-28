const express = require('express');
const multer = require('multer');
const router = express.Router();
const eventsController = require('./events.controller');
const {
  authenticate,
  requireLeadOrCTO,
  requireSUOOrAbove,
  requireServiceAccess,
  scopeToUnit,
} = require('../../shared/rbac');

const ceAccess = requireServiceAccess('camps_events');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// ── Overview ─────────────────────────────────────────────────────────────────
router.get('/overview', authenticate, scopeToUnit, eventsController.getOverview);

// ── Camp Notices (Broadcast & Vacancies) ──────────────────────────────────────
router.get('/notices', authenticate, scopeToUnit, eventsController.listNotices);
router.post('/notices', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.createNotice);
router.get('/notices/:id', authenticate, scopeToUnit, eventsController.getNoticeDetails);
router.put('/notices/:id', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.updateNotice);
router.put('/notices/:id/voting', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.updateCampVoting);
router.delete('/notices/:id', authenticate, requireLeadOrCTO, ceAccess, scopeToUnit, eventsController.deleteNotice);

// ── Cadet Application / Expression of Interest ───────────────────────────────
router.post('/notices/:id/apply', authenticate, scopeToUnit, eventsController.applyForCamp);
router.patch('/notices/:id/camp-form', authenticate, scopeToUnit, eventsController.markCampFormSubmitted);

// ── Admin Nomination Engine ──────────────────────────────────────────────────
router.post('/notices/:id/nominate', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.nominateCadets);

// ── Post-Camp Feedback & Verification ────────────────────────────────────────
router.post('/notices/:id/feedback', authenticate, scopeToUnit, eventsController.submitFeedback);
router.post('/notices/:id/verify-feedback/:cadetId', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.verifyFeedback);

// ── Past Camp Claims (Mid-Tenure Transition) ─────────────────────────────────
router.post('/claims', authenticate, scopeToUnit, eventsController.claimPastCamp);
router.get('/claims', authenticate, scopeToUnit, eventsController.listClaims);
router.post('/claims/:id/verify', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.verifyClaim);

// ── Master Unit Camp Ledger ──────────────────────────────────────────────────
router.get('/ledger', authenticate, scopeToUnit, eventsController.getLedger);

// ── Roll of Honour (Medals & Pride of AUS-NCC) ───────────────────────────────
router.get('/roll-of-honour', authenticate, scopeToUnit, eventsController.getRollOfHonour);

// ═══════════════════════════════════════════════════════════════════════════════
// ── Institutional Events & AI Planning Operations ────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════

// Shared Calendar (Camps + Institutional Events)
router.get('/calendar', authenticate, scopeToUnit, eventsController.getCalendar);

// Event Settings / Annual Event Calendar Catalog (single source for Admin & Cadet calendars)
router.get('/catalog', authenticate, scopeToUnit, eventsController.listEventCatalog);
router.post('/catalog', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.createEventCatalogItem);
router.put('/catalog/:id', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.updateEventCatalogItem);
router.delete('/catalog/:id', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.deleteEventCatalogItem);

// Institutional Events Listing & Details
router.get('/institutional', authenticate, scopeToUnit, eventsController.listInstitutionalEvents);
router.get('/institutional/:id', authenticate, scopeToUnit, eventsController.getInstitutionalEventDetails);

// Event Planning & Broadcast (SUO Draft -> CTO Approve)
router.post('/institutional', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.createInstitutionalEventDraft);
router.put('/institutional/:id', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.updateInstitutionalEventDraft);
router.post('/institutional/:id/publish', authenticate, requireLeadOrCTO, ceAccess, scopeToUnit, eventsController.approveAndPublishEvent);
router.delete('/institutional/completed-by-year/:year', authenticate, requireLeadOrCTO, ceAccess, scopeToUnit, eventsController.deleteCompletedEventsByYear);
router.delete('/institutional/:id', authenticate, requireLeadOrCTO, ceAccess, scopeToUnit, eventsController.deleteInstitutionalEvent);

// Cadet Volunteering & Squad Duty Assignments
router.post('/institutional/:id/volunteer', authenticate, scopeToUnit, eventsController.volunteerForEvent);
router.put('/institutional/:id/voting', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.updateEventVoting);
router.post('/institutional/:id/nominate', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.nominateEventSquad);
router.put('/institutional/:id/roles', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.updateEventRoles);
router.put('/institutional/:id/reporting-time', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.setReportingTime);

// Roll Call, Finish Event & Past Event Highlights
router.post('/institutional/:id/attendance', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.markEventAttendance);
router.post('/institutional/:id/moments-photo', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, upload.single('photo'), eventsController.uploadEventMomentPhoto);
router.post('/institutional/:id/dossier', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.saveEventDossier);

// 2-Job AI Strategy & Execution Assistant
router.post('/ai-plan', authenticate, requireSUOOrAbove, ceAccess, scopeToUnit, eventsController.generateAIEventPlan);

module.exports = router;
