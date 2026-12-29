const { Router } = require('express');
const multer = require('multer');
const { authenticate, authorize, requireServiceAccess, scopeToUnit } = require('../../shared/rbac');
const ctrl = require('./users.controller');
const adminsCtrl = require('./admins.controller');

const router = Router();

// Multer — in-memory storage for CSV uploads
const upload = multer({ storage: multer.memoryStorage() });

// ── Officer Accounts & Role Management (must be before /:id) ────────
router.get('/admins/me', authenticate, authorize('lead_admin', 'cto', 'suo'), adminsCtrl.getMyAdminRecord);
router.patch('/admins/me/profile', authenticate, authorize('lead_admin', 'cto', 'suo'), adminsCtrl.updateMyAdminProfile);
router.get('/admins/audit-logs', authenticate, authorize('lead_admin'), adminsCtrl.listAuditLogs);
router.get('/admins', authenticate, authorize('lead_admin'), adminsCtrl.listAdmins);
router.post('/admins', authenticate, authorize('lead_admin'), adminsCtrl.createAdmin);
router.patch('/admins/:id', authenticate, authorize('lead_admin'), adminsCtrl.updateAdmin);
router.delete('/admins/:id', authenticate, authorize('lead_admin'), adminsCtrl.deleteAdmin);
router.patch('/admins/:id/access', authenticate, authorize('lead_admin'), adminsCtrl.updateAdminAccess);
router.patch('/admins/:id/status', authenticate, authorize('lead_admin'), adminsCtrl.updateAdminStatus);
router.patch('/admins/:id/handover-permission', authenticate, authorize('lead_admin'), adminsCtrl.setHandoverPermission);
router.post('/admins/:id/handover', authenticate, authorize('lead_admin', 'cto', 'suo'), adminsCtrl.submitHandover);
router.post('/admins/:id/cancel-handover', authenticate, authorize('lead_admin'), adminsCtrl.cancelPendingHandover);
router.post('/admins/:id/resend-invite', authenticate, authorize('lead_admin'), adminsCtrl.resendAdminInvite);

// List users
router.get(
  '/',
  authenticate,
  authorize('lead_admin', 'cto', 'suo', 'assistant'),
  requireServiceAccess('cadets', 'attendance'),
  scopeToUnit,
  ctrl.getUsers
);

// Create user
router.post(
  '/',
  authenticate,
  authorize('lead_admin', 'cto'),
  scopeToUnit,
  ctrl.createUser
);

// Promote preview (must be before /:id to avoid route conflict)
router.get(
  '/promote-preview',
  authenticate,
  authorize('lead_admin', 'cto'),
  scopeToUnit,
  ctrl.promotePreview
);

// Execute promotion
router.post(
  '/promote',
  authenticate,
  authorize('lead_admin', 'cto'),
  scopeToUnit,
  ctrl.promoteAll
);

// Import CSV
router.post(
  '/import-csv',
  authenticate,
  authorize('lead_admin', 'cto'),
  scopeToUnit,
  upload.single('file'),
  ctrl.importCSV
);

// Cadet onboarding & own profile update (must be before /:id)
router.put('/me/profile', authenticate, ctrl.updateMyProfile);
router.post('/me/photo', authenticate, upload.single('photo'), ctrl.uploadMyPhoto);
router.get('/me/notes', authenticate, ctrl.getMyNotes);
router.post('/me/notes', authenticate, ctrl.createMyNote);
router.patch('/me/notes/:noteId/pin', authenticate, ctrl.togglePinMyNote);
router.delete('/me/notes/:noteId', authenticate, ctrl.deleteMyNote);

// Single user CRUD
router.get('/:id', authenticate, ctrl.getUserById);
router.put('/:id', authenticate, authorize('lead_admin', 'cto'), ctrl.updateUser);
router.delete('/:id', authenticate, authorize('lead_admin', 'cto'), ctrl.deactivateUser);

module.exports = router;
