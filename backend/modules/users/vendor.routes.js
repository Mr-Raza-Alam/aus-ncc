const express = require('express');
const multer = require('multer');
const router = express.Router();
const vendorController = require('./vendor.controller');
const {
  authenticate,
  requireLeadOrCTO,
  requireSUOOrAbove,
  requireServiceAccess,
  scopeToUnit,
} = require('../../shared/rbac');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// ── Vendor Portal Authentication & Lifecycle (Vendor JWT) ───────────────────
router.post('/register/send-otp', vendorController.sendVendorRegisterOtp);
router.post('/register', vendorController.registerVendor);
router.post('/login', vendorController.loginVendor);
router.post('/forgot-password/send-otp', vendorController.sendVendorForgotOtp);
router.post('/forgot-password/verify', vendorController.verifyVendorForgotOtp);
router.post('/forgot-password', vendorController.resetPasswordWithAadhaar);
router.post('/onboarding', vendorController.authenticateVendor, vendorController.onboardVendor);
router.get('/dashboard', vendorController.authenticateVendor, vendorController.getVendorDashboard);
router.post('/payment', vendorController.authenticateVendor, vendorController.recordPayment);

// ── Admin Vendor Management (Admin JWT + Unit Scope) ────────────────────────
router.get('/admin/contacts', authenticate, requireSUOOrAbove, requireServiceAccess('vendors'), scopeToUnit, vendorController.adminListContacts);
router.post('/admin/contacts', authenticate, requireSUOOrAbove, requireServiceAccess('vendors'), scopeToUnit, vendorController.adminCreateContact);
router.put('/admin/contacts/:id', authenticate, requireSUOOrAbove, requireServiceAccess('vendors'), scopeToUnit, vendorController.adminUpdateContact);
router.delete('/admin/contacts/:id', authenticate, requireLeadOrCTO, requireServiceAccess('vendors'), scopeToUnit, vendorController.adminDeleteContact);

router.get('/admin/reports', authenticate, requireSUOOrAbove, requireServiceAccess('vendors'), scopeToUnit, vendorController.adminListReports);
router.post('/admin/reports', authenticate, requireSUOOrAbove, requireServiceAccess('vendors'), scopeToUnit, upload.single('billProof'), vendorController.adminCreateReport);
router.delete('/admin/reports/:id', authenticate, requireLeadOrCTO, requireServiceAccess('vendors'), scopeToUnit, vendorController.adminDeleteReport);

router.get('/admin/payments', authenticate, requireSUOOrAbove, requireServiceAccess('vendors'), scopeToUnit, vendorController.adminListPayments);
router.patch('/admin/payments/:vendorId/:paymentId/verify', authenticate, requireLeadOrCTO, requireServiceAccess('vendors'), scopeToUnit, vendorController.adminVerifyPayment);

module.exports = router;
