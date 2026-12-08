const { Router } = require('express');
const { authenticate } = require('../../shared/rbac');
const {
  login,
  sendCadetRegisterOtp,
  cadetRegister,
  changePassword,
  verifyForgotPassword,
  forgotPassword,
  getMe,
} = require('./auth.controller');

const router = Router();

router.post('/login', login);
router.post('/cadet-register/send-otp', sendCadetRegisterOtp);
router.post('/cadet-register', cadetRegister);
router.post('/forgot-password/verify', verifyForgotPassword);
router.post('/forgot-password', forgotPassword);
router.post('/change-password', authenticate, changePassword);
router.get('/me', authenticate, getMe);

module.exports = router;
