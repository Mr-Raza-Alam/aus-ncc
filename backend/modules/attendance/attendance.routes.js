const express = require('express');
const multer = require('multer');
const {
  authenticate,
  requireLeadOrCTO,
  requireSUOOrAbove,
  requireServiceAccess,
  scopeToUnit,
} = require('../../shared/rbac');
const attendanceCtrl = require('./attendance.controller');

const router = express.Router();

// In-memory file upload middleware (Serverless compliant)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
});

// All routes require authentication and unit scoping
router.use(authenticate);
router.use(scopeToUnit);

// ── 1. Roster Routes ────────────────────────────────────────────────
// POST /api/attendance/roster/import (multipart CSV + year=1|2|3) [Lead/CTO]
router.post(
  '/roster/import',
  requireLeadOrCTO,
  requireServiceAccess('cadets', 'attendance'),
  upload.single('file'),
  attendanceCtrl.importRoster
);

// GET /api/attendance/roster [Lead/CTO/SUO(view)]
router.get(
  '/roster',
  requireSUOOrAbove,
  requireServiceAccess('cadets', 'attendance'),
  attendanceCtrl.getRoster
);

// GET /api/attendance/alumni [Lead/CTO/SUO(view)]
router.get(
  '/alumni',
  requireSUOOrAbove,
  requireServiceAccess('cadets', 'attendance'),
  attendanceCtrl.getAlumni
);

// PATCH /api/attendance/roster/:userId [Lead/CTO]
router.patch(
  '/roster/:userId',
  requireLeadOrCTO,
  requireServiceAccess('cadets', 'attendance'),
  attendanceCtrl.updateCadet
);

// DELETE /api/attendance/roster/:userId [Lead/CTO]
router.delete(
  '/roster/:userId',
  requireLeadOrCTO,
  requireServiceAccess('cadets', 'attendance'),
  attendanceCtrl.deleteCadet
);

// ── 2. Session Routes ───────────────────────────────────────────────
// POST /api/attendance/session/open [SUO/CTO]
router.post(
  '/session/open',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.openSession
);

// POST /api/attendance/session/:id/photo [SUO/CTO]
router.post(
  '/session/:id/photo',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  upload.single('photo'),
  attendanceCtrl.uploadPhoto
);

// POST /api/attendance/session/:id/extend [SUO/CTO]
router.post(
  '/session/:id/extend',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.extendSession
);

// POST /api/attendance/session/:id/close [SUO/CTO]
router.post(
  '/session/:id/close',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.closeSession
);

// PATCH /api/attendance/session/:id/category [SUO/CTO]
router.patch(
  '/session/:id/category',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.updateSessionCategory
);

// GET /api/attendance/session/:id/ner-csv [SUO/CTO]
router.get(
  '/session/:id/ner-csv',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.downloadNERCSV
);

// POST /api/attendance/session/:id/ner-done [SUO/CTO]
router.post(
  '/session/:id/ner-done',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.markNERDone
);

// GET /api/attendance/session/:id/live-roster [SUO/CTO]
router.get(
  '/session/:id/live-roster',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.getSessionLiveRoster
);

// GET /api/attendance/session/active [any logged-in user]
router.get(
  '/session/active',
  attendanceCtrl.getActiveSession
);

// GET /api/attendance/session/latest-closed [SUO/CTO/Lead]
router.get(
  '/session/latest-closed',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.getLatestClosedSession
);

// GET /api/attendance/session/history [SUO/CTO/Lead]
router.get(
  '/session/history',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.getSessionHistory
);

// PATCH /api/attendance/session/:id/strength [Lead/CTO]
router.patch(
  '/session/:id/strength',
  requireLeadOrCTO,
  requireServiceAccess('attendance'),
  attendanceCtrl.updateSessionStrength
);

// DELETE /api/attendance/session/:id [Lead/CTO]
router.delete(
  '/session/:id',
  requireLeadOrCTO,
  requireServiceAccess('attendance'),
  attendanceCtrl.deleteSession
);

// ── 3. Marking Routes ───────────────────────────────────────────────
// POST /api/attendance/mark [cadet (geo)]
router.post(
  '/mark',
  attendanceCtrl.markAttendance
);

// POST /api/attendance/manual-mark [SUO/CTO (audited)]
router.post(
  '/manual-mark',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.manualMark
);

// ── 4. Reports & History ────────────────────────────────────────────
// GET /api/attendance/me [cadet — own % + history]
router.get(
  '/me',
  attendanceCtrl.getMyAttendance
);

// POST /api/attendance/me/clear-history [cadet — display-only clear]
router.post(
  '/me/clear-history',
  attendanceCtrl.clearMyAttendanceHistory
);

// POST /api/attendance/me/restore-history [cadet — restore display]
router.post(
  '/me/restore-history',
  attendanceCtrl.restoreMyAttendanceHistory
);

// GET /api/attendance/reports [SUO/CTO]
router.get(
  '/reports',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.getUnitReports
);

// PATCH /api/attendance/reports/:userId/parades [Lead/CTO]
router.patch(
  '/reports/:userId/parades',
  requireLeadOrCTO,
  requireServiceAccess('attendance'),
  attendanceCtrl.adjustAttendanceCount
);

// GET /api/attendance/reports/export [SUO/CTO]
router.get(
  '/reports/export',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.exportReports
);

// ── 5. Refreshment Routes ───────────────────────────────────────────
// POST /api/attendance/refreshment/bill [SUO/CTO]
router.post(
  '/refreshment/bill',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  upload.single('billImage'),
  attendanceCtrl.uploadBill
);

// POST /api/attendance/refreshment/payment [CTO only]
router.post(
  '/refreshment/payment',
  requireLeadOrCTO,
  requireServiceAccess('attendance'),
  attendanceCtrl.recordPayment
);

// GET /api/attendance/refreshment/ledger [CTO (SUO read-only)]
router.get(
  '/refreshment/ledger',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.getLedger
);

// ── 6. Promotion Routes ─────────────────────────────────────────────
// GET /api/attendance/promote/preview [Lead/CTO]
router.get(
  '/promote/preview',
  requireLeadOrCTO,
  requireServiceAccess('cadets', 'attendance'),
  attendanceCtrl.previewPromotion
);

// POST /api/attendance/promote [Lead/CTO]
router.post(
  '/promote',
  requireLeadOrCTO,
  requireServiceAccess('cadets', 'attendance'),
  attendanceCtrl.executePromotion
);

// ── 7. Settings Routes ─────────────────────────────────────────────
// GET /api/attendance/settings [SUO/CTO/Lead]
router.get(
  '/settings',
  requireSUOOrAbove,
  requireServiceAccess('attendance'),
  attendanceCtrl.getSettings
);

// PUT /api/attendance/settings [CTO]
router.put(
  '/settings',
  requireLeadOrCTO,
  requireServiceAccess('attendance'),
  attendanceCtrl.updateSettings
);

module.exports = router;
