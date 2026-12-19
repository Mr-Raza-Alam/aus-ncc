const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Vendor = require('./vendor.model');
const { issueOtp, verifyOtp } = require('../../shared/otp');
const { sendOtpEmail, sendVendorWelcomeEmail } = require('../../shared/mailer');

const JWT_SECRET = process.env.JWT_SECRET || 'aus-ncc-jwt-secret-key-2026';

// Step 0: Send 4-digit Email OTP for Vendor Registration
exports.sendVendorRegisterOtp = async (req, res) => {
  try {
    const { unit, name, email, mobile } = req.body;

    if (!unit || !name || !email || !mobile) {
      return res.status(400).json({ success: false, message: 'All registration fields are required.' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanMobile = mobile.trim();

    const existingVendor = await Vendor.findOne({
      $or: [{ email: cleanEmail }, { mobile: cleanMobile }],
    });

    if (existingVendor) {
      return res.status(409).json({
        success: false,
        message: 'A vendor with this Email or Mobile number is already registered.',
      });
    }

    const { otp, expiresInMinutes } = await issueOtp({
      email: cleanEmail,
      purpose: 'vendor_register',
    });

    await sendOtpEmail({
      to: cleanEmail,
      name: name.trim(),
      otp,
      purposeLabel: 'Vendor Portal Registration',
    });

    return res.status(200).json({
      success: true,
      message: `A 4-digit verification code has been sent to ${cleanEmail}.`,
      expiresInMinutes,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Could not send verification OTP.',
    });
  }
};

// Register Vendor (requires 4-digit Email OTP)
exports.registerVendor = async (req, res) => {
  try {
    const { unit, name, email, mobile, password, otp } = req.body;

    if (!unit || !name || !email || !mobile || !password) {
      return res.status(400).json({ success: false, message: 'All registration fields are required.' });
    }

    if (!otp) {
      return res.status(400).json({ success: false, message: '4-digit Email OTP is required to register.' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanMobile = mobile.trim();

    const existingVendor = await Vendor.findOne({
      $or: [{ email: cleanEmail }, { mobile: cleanMobile }],
    });

    if (existingVendor) {
      return res.status(409).json({
        success: false,
        message: 'A vendor with this Email or Mobile number is already registered.',
      });
    }

    await verifyOtp({
      email: cleanEmail,
      purpose: 'vendor_register',
      otp,
    });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const vendor = new Vendor({
      unit,
      name: name.trim(),
      email: cleanEmail,
      emailVerified: true,
      mobile: cleanMobile,
      password: hashedPassword,
    });

    await vendor.save();

    const token = jwt.sign(
      { id: vendor._id, role: 'vendor', unit: vendor.unit },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.status(201).json({
      success: true,
      message: 'Vendor registered successfully.',
      token,
      vendor: {
        id: vendor._id,
        unit: vendor.unit,
        name: vendor.name,
        email: vendor.email,
        mobile: vendor.mobile,
        canteen: vendor.canteen,
        registration: vendor.registration,
        isOnboarded: vendor.isOnboarded,
      },
    });
  } catch (err) {
    console.error('registerVendor error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Server error during registration.' });
  }
};

// Login Vendor
exports.loginVendor = async (req, res) => {
  try {
    const { identifier, password, unit } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({ success: false, message: 'Identifier and Password are required.' });
    }

    const query = {
      $or: [
        { registration: identifier.trim() },
        { mobile: identifier.trim() },
        { email: identifier.toLowerCase().trim() },
      ],
    };

    if (unit) {
      query.unit = unit;
    }

    const vendor = await Vendor.findOne(query);

    if (!vendor) {
      return res.status(400).json({
        success: false,
        message: 'No registered vendor found matching this Identifier.',
      });
    }

    const isMatch = await bcrypt.compare(password, vendor.password);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Invalid credentials entered.' });
    }

    const token = jwt.sign(
      { id: vendor._id, role: 'vendor', unit: vendor.unit },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.json({
      success: true,
      message: 'Vendor login successful.',
      token,
      vendor: {
        id: vendor._id,
        unit: vendor.unit,
        name: vendor.name,
        email: vendor.email,
        mobile: vendor.mobile,
        canteen: vendor.canteen,
        registration: vendor.registration,
        address: vendor.address,
        account: vendor.account,
        ifsc: vendor.ifsc,
        bank: vendor.bank,
        isOnboarded: vendor.isOnboarded,
      },
    });
  } catch (err) {
    console.error('loginVendor error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Server error during login.' });
  }
};

// Onboard Vendor
exports.onboardVendor = async (req, res) => {
  try {
    const vendorId = req.vendor?.id || req.body.vendorId;
    const { canteen, registration, address, aadhaarProofUrl, account, ifsc, bank } = req.body;

    if (!vendorId) {
      return res.status(401).json({ success: false, message: 'Unauthorized vendor session.' });
    }

    const vendor = await Vendor.findById(vendorId);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor record not found.' });
    }

    const wasOnboarded = Boolean(vendor.isOnboarded);

    vendor.canteen = canteen || vendor.canteen;
    vendor.registration = registration || vendor.registration;
    vendor.address = address || vendor.address;
    vendor.aadhaarNo = req.body.aadhaarNo || vendor.aadhaarNo;
    vendor.aadhaarProofUrl = aadhaarProofUrl || vendor.aadhaarProofUrl;
    vendor.account = account || vendor.account;
    vendor.ifsc = ifsc || vendor.ifsc;
    vendor.bank = bank || vendor.bank;
    vendor.isOnboarded = true;

    await vendor.save();

    // Non-blocking vendor welcome email on first onboarding completion
    if (!wasOnboarded && vendor.email) {
      sendVendorWelcomeEmail({
        to: vendor.email,
        name: vendor.name,
        canteen: vendor.canteen,
        registration: vendor.registration,
        unit: vendor.unit,
      }).catch((mailErr) => {
        console.error('[MAILER] Vendor welcome email failed (non-blocking):', mailErr.message);
      });
    }

    return res.json({
      success: true,
      message: 'Vendor onboarding completed successfully.',
      vendor: {
        id: vendor._id,
        unit: vendor.unit,
        name: vendor.name,
        canteen: vendor.canteen,
        registration: vendor.registration,
        address: vendor.address,
        isOnboarded: vendor.isOnboarded,
      },
    });
  } catch (err) {
    console.error('onboardVendor error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Server error during onboarding.' });
  }
};

// Get Vendor Profile & Dashboard Data
exports.getVendorDashboard = async (req, res) => {
  try {
    const vendorId = req.vendor?.id || req.query.vendorId;
    if (!vendorId) {
      return res.status(401).json({ success: false, message: 'Unauthorized vendor session.' });
    }

    const vendor = await Vendor.findById(vendorId).select('-password');
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    return res.json({
      success: true,
      vendor,
    });
  } catch (err) {
    console.error('getVendorDashboard error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Server error.' });
  }
};

// Record Payment from Unit
exports.recordPayment = async (req, res) => {
  try {
    const vendorId = req.vendor?.id || req.body.vendorId;
    const { date, time, amount, reference } = req.body;

    if (!vendorId || !date || !amount || !reference) {
      return res.status(400).json({ success: false, message: 'All payment fields are required.' });
    }

    const vendor = await Vendor.findById(vendorId);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    vendor.payments.unshift({
      date,
      time: time || '10:00 AM',
      amount: Number(amount),
      reference,
    });

    await vendor.save();

    return res.json({
      success: true,
      message: 'Payment recorded successfully.',
      payments: vendor.payments,
    });
  } catch (err) {
    console.error('recordPayment error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Server error.' });
  }
};

// Step 1 (Forgot Password): Send 4-digit Email OTP to registered Vendor Email
exports.sendVendorForgotOtp = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email || !email.trim()) {
      return res.status(400).json({
        success: false,
        field: 'email',
        message: 'Registered Email-ID is required.',
      });
    }

    const cleanEmail = email.toLowerCase().trim();
    const vendor = await Vendor.findOne({ email: cleanEmail });
    if (!vendor) {
      return res.status(404).json({
        success: false,
        field: 'email',
        message: 'No registered vendor account found with this Email-ID.',
      });
    }

    const { otp, expiresInMinutes } = await issueOtp({
      email: cleanEmail,
      purpose: 'vendor_forgot',
    });

    await sendOtpEmail({
      to: cleanEmail,
      name: vendor.name,
      otp,
      purposeLabel: 'Vendor Password Reset',
    });

    return res.status(200).json({
      success: true,
      message: `A 4-digit OTP has been sent to ${cleanEmail}.`,
      expiresInMinutes,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      field: 'email',
      message: err.message || 'Could not send password reset OTP.',
    });
  }
};

// Step 2 (Forgot Password): Verify 4-digit OTP and issue short-lived resetToken
exports.verifyVendorForgotOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;
    const cleanEmail = String(email || '').toLowerCase().trim();

    if (!cleanEmail) {
      return res.status(400).json({ success: false, field: 'email', message: 'Email-ID is required.' });
    }

    const vendor = await Vendor.findOne({ email: cleanEmail });
    if (!vendor) {
      return res.status(404).json({
        success: false,
        field: 'email',
        message: 'No registered vendor account found with this Email-ID.',
      });
    }

    await verifyOtp({
      email: cleanEmail,
      purpose: 'vendor_forgot',
      otp,
    });

    const resetToken = jwt.sign(
      { id: vendor._id, purpose: 'vendor_pw_reset', unit: vendor.unit },
      JWT_SECRET,
      { expiresIn: '10m' }
    );

    return res.status(200).json({
      success: true,
      data: {
        resetToken,
        vendor: {
          name: vendor.name,
          email: vendor.email,
          unit: vendor.unit,
        },
      },
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      field: 'otp',
      message: err.message || 'OTP verification failed.',
    });
  }
};

// Step 3 (Forgot Password): Reset Password via verified resetToken (with Aadhaar fallback)
exports.resetPasswordWithAadhaar = async (req, res) => {
  try {
    const { resetToken, identifier, aadhaarNo, newPassword } = req.body;

    if (resetToken) {
      if (!newPassword || newPassword.length < 6) {
        return res.status(400).json({
          success: false,
          field: 'newPassword',
          message: 'New password must be at least 6 characters long.',
        });
      }

      let decoded;
      try {
        decoded = jwt.verify(resetToken, JWT_SECRET);
      } catch {
        return res.status(401).json({
          success: false,
          message: 'Verification expired. Please verify your email and OTP again.',
        });
      }

      if (decoded.purpose !== 'vendor_pw_reset' || !decoded.id) {
        return res.status(401).json({ success: false, message: 'Invalid verification token.' });
      }

      const vendor = await Vendor.findById(decoded.id);
      if (!vendor) {
        return res.status(404).json({ success: false, message: 'Vendor record not found.' });
      }

      const salt = await bcrypt.genSalt(10);
      vendor.password = await bcrypt.hash(newPassword, salt);
      await vendor.save();

      return res.json({
        success: true,
        message: 'Password updated successfully! Redirecting to Vendor Login…',
        unit: vendor.unit,
      });
    }

    if (!identifier || !aadhaarNo || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Identifier, Aadhaar Number, and New Password are required.',
      });
    }

    const cleanAadhaar = aadhaarNo.replace(/\s+/g, '').trim();

    const vendor = await Vendor.findOne({
      $or: [
        { registration: identifier.trim() },
        { mobile: identifier.trim() },
        { email: identifier.toLowerCase().trim() },
      ],
    });

    if (!vendor) {
      return res.status(404).json({
        success: false,
        message: 'No vendor record matches the provided identifier.',
      });
    }

    const savedAadhaar = (vendor.aadhaarNo || '').replace(/\s+/g, '').trim();

    if (!savedAadhaar || savedAadhaar !== cleanAadhaar) {
      return res.status(400).json({
        success: false,
        message: 'Aadhaar verification failed. The provided number does not match registered records.',
      });
    }

    const salt = await bcrypt.genSalt(10);
    vendor.password = await bcrypt.hash(newPassword, salt);
    await vendor.save();

    return res.json({
      success: true,
      message: 'Password successfully reset. You may now login with your new password.',
    });
  } catch (err) {
    console.error('resetPasswordWithAadhaar error:', err);
    return res.status(500).json({ success: false, message: 'Server error during password reset.' });
  }
};
