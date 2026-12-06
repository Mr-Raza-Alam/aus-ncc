const express = require('express');
const router = express.Router();
const vendorController = require('./vendor.controller');

// Vendor authentication & lifecycle
router.post('/register', vendorController.registerVendor);
router.post('/login', vendorController.loginVendor);
router.post('/forgot-password', vendorController.resetPasswordWithAadhaar);
router.post('/onboarding', vendorController.onboardVendor);
router.get('/dashboard', vendorController.getVendorDashboard);
router.post('/payment', vendorController.recordPayment);

module.exports = router;
