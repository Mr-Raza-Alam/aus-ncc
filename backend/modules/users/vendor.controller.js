const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Vendor = require('./vendor.model');
const VendorContact = require('./vendorContact.model');
const VendorRefreshmentReport = require('./vendorRefreshmentReport.model');
const { issueOtp, verifyOtp } = require('../../shared/otp');
const { isStrongPassword, PASSWORD_RULE_MESSAGE } = require('../../shared/passwordRule');
const {
  sendOtpEmail,
  sendVendorWelcomeEmail,
  sendVendorSubmissionAlertEmail,
  getUnitAdminEmails,
} = require('../../shared/mailer');
const { uploadFile } = require('../../shared/storage');

const JWT_SECRET = process.env.JWT_SECRET || 'aus-ncc-jwt-secret-key-2026';

// Vendor JWT Auth Middleware (prevents spoofing vendorId in body/query)
exports.authenticateVendor = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Vendor login required.' });
    }
    const token = authHeader.slice(7).trim();
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch {
      return res.status(401).json({ success: false, message: 'Invalid or expired vendor session.' });
    }
    if (decoded.role !== 'vendor' || !decoded.id) {
      return res.status(403).json({ success: false, message: 'Vendor access required.' });
    }
    const vendor = await Vendor.findById(decoded.id);
    if (!vendor) {
      return res.status(401).json({ success: false, message: 'Vendor account not found.' });
    }
    req.vendor = { id: String(vendor._id), unit: vendor.unit, doc: vendor };
    return next();
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Vendor authentication error.' });
  }
};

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

    if (!isStrongPassword(password)) {
      return res.status(400).json({ success: false, message: PASSWORD_RULE_MESSAGE });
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

// Onboard Vendor (JWT-protected)
exports.onboardVendor = async (req, res) => {
  try {
    const vendorId = req.vendor?.id;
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

    // Await welcome email before returning so Vercel serverless does not freeze mid-send (non-fatal on error)
    if (!wasOnboarded && vendor.email) {
      try {
        await sendVendorWelcomeEmail({
          to: vendor.email,
          name: vendor.name,
          canteen: vendor.canteen,
          registration: vendor.registration,
          unit: vendor.unit,
        });
      } catch (mailErr) {
        console.error('[MAILER] Vendor welcome email failed (non-blocking):', mailErr.message);
      }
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

// Get Vendor Profile & Dashboard Data (JWT-protected + live Admin refreshment reports)
exports.getVendorDashboard = async (req, res) => {
  try {
    const vendorId = req.vendor?.id;
    if (!vendorId) {
      return res.status(401).json({ success: false, message: 'Unauthorized vendor session.' });
    }

    const vendor = await Vendor.findById(vendorId).select('-password');
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    const refreshmentReports = await VendorRefreshmentReport.find({ unit: vendor.unit })
      .sort({ date: -1, createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      vendor,
      refreshmentReports,
    });
  } catch (err) {
    console.error('getVendorDashboard error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Server error.' });
  }
};

// Record Payment from Unit (JWT-protected — vendorId strictly from token)
exports.recordPayment = async (req, res) => {
  try {
    const vendorId = req.vendor?.id;
    const { date, time, amount, reference } = req.body;

    if (!vendorId || !date || !amount || !reference) {
      return res.status(400).json({ success: false, message: 'All payment fields are required.' });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Amount must be greater than 0.' });
    }

    const vendor = await Vendor.findById(vendorId);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found.' });
    }

    vendor.payments.unshift({
      date,
      time: time || '10:00 AM',
      amount: numericAmount,
      reference: String(reference).trim(),
      verified: false,
      verifiedBy: null,
      verifiedAt: null,
    });

    await vendor.save();

    // Notify unit's active CTO & SUO about new vendor payment claim (Vercel-safe await, non-fatal)
    try {
      const recipients = await getUnitAdminEmails(vendor.unit);
      await sendVendorSubmissionAlertEmail({
        to: recipients,
        unit: vendor.unit,
        submissionType: 'payment',
        vendorName: vendor.name,
        canteen: vendor.canteen,
        amount: numericAmount,
        reference: String(reference).trim(),
        dateLabel: String(date),
      });
    } catch (mailErr) {
      console.error('[MAILER] Vendor payment alert failed (non-blocking):', mailErr.message);
    }

    return res.json({
      success: true,
      message: 'Payment submitted for admin verification.',
      payments: vendor.payments,
    });
  } catch (err) {
    console.error('recordPayment error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Server error.' });
  }
};

// ══════════════════════════════════════════════════════════════════════════════
// Admin Vendor Management Endpoints
// ══════════════════════════════════════════════════════════════════════════════

exports.adminListContacts = async (req, res) => {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const data = await VendorContact.find({ unit }).sort({ vendorStatus: 1, createdAt: -1 }).lean();
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Failed to load vendor directory.' });
  }
};

exports.adminCreateContact = async (req, res) => {
  try {
    const unit = req.body.unit || req.effectiveUnit || '3AB';
    const { shopName, venue, ownerName, mobile, vendorStatus } = req.body || {};
    if (!shopName || !shopName.trim()) {
      return res.status(400).json({ success: false, message: 'Shop name is required.' });
    }
    const created = await VendorContact.create({
      unit,
      shopName: shopName.trim(),
      venue: String(venue || '').trim(),
      ownerName: String(ownerName || '').trim(),
      mobile: String(mobile || '').trim(),
      vendorStatus: vendorStatus === 'active' ? 'active' : 'backup',
      createdBy: req.user?._id || null,
    });
    return res.status(201).json({ success: true, data: created, message: 'Vendor added to directory.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Failed to add vendor.' });
  }
};

exports.adminUpdateContact = async (req, res) => {
  try {
    const unit = req.body.unit || req.effectiveUnit || '3AB';
    const doc = await VendorContact.findOne({ _id: req.params.id, unit });
    if (!doc) return res.status(404).json({ success: false, message: 'Vendor record not found.' });

    const { shopName, venue, ownerName, mobile, vendorStatus } = req.body || {};
    if (shopName !== undefined && !String(shopName).trim()) {
      return res.status(400).json({ success: false, message: 'Shop name cannot be empty.' });
    }
    if (shopName !== undefined) doc.shopName = String(shopName).trim();
    if (venue !== undefined) doc.venue = String(venue).trim();
    if (ownerName !== undefined) doc.ownerName = String(ownerName).trim();
    if (mobile !== undefined) doc.mobile = String(mobile).trim();
    if (vendorStatus === 'active' || vendorStatus === 'backup') doc.vendorStatus = vendorStatus;

    await doc.save();
    return res.json({ success: true, data: doc, message: 'Vendor updated.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Failed to update vendor.' });
  }
};

exports.adminDeleteContact = async (req, res) => {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const deleted = await VendorContact.findOneAndDelete({ _id: req.params.id, unit });
    if (!deleted) return res.status(404).json({ success: false, message: 'Vendor record not found.' });
    return res.json({ success: true, message: 'Vendor removed from directory.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Failed to delete vendor.' });
  }
};

exports.adminListReports = async (req, res) => {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const data = await VendorRefreshmentReport.find({ unit })
      .sort({ date: -1, createdAt: -1 })
      .lean();
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Failed to load refreshment reports.' });
  }
};

exports.adminCreateReport = async (req, res) => {
  try {
    const unit = req.body.unit || req.effectiveUnit || '3AB';
    const { date, time, billAmount, suppliedItems } = req.body || {};
    if (!date || !billAmount || !suppliedItems) {
      return res.status(400).json({ success: false, message: 'Date, bill amount, and supplied items are required.' });
    }
    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid date.' });
    }
    const numericAmount = Number(billAmount);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      return res.status(400).json({ success: false, message: 'Invalid bill amount.' });
    }

    let billProofUrl = '';
    if (req.file && req.file.buffer) {
      const ext = (req.file.mimetype || 'image/jpeg').includes('png') ? 'png' : 'jpg';
      const key = `vendor-bills/${unit}/${Date.now()}.${ext}`;
      billProofUrl = await uploadFile(req.file.buffer, key, req.file.mimetype || 'image/jpeg');
    }

    const created = await VendorRefreshmentReport.create({
      unit,
      date: parsedDate,
      time: String(time || '09:15 AM').trim(),
      billAmount: numericAmount,
      suppliedItems: String(suppliedItems).trim(),
      billProofUrl,
      uploadedBy: req.user?._id || null,
    });

    // Notify other active unit officers (e.g. CTO when SUO uploads a bill); exclude uploader
    try {
      const recipients = await getUnitAdminEmails(unit, { excludeEmail: req.user?.email });
      if (recipients.length > 0) {
        await sendVendorSubmissionAlertEmail({
          to: recipients,
          unit,
          submissionType: 'bill',
          submittedBy: req.user?.name || 'Unit Officer',
          amount: numericAmount,
          dateLabel: String(date),
          items: String(suppliedItems).trim(),
        });
      }
    } catch (mailErr) {
      console.error('[MAILER] Refreshment bill alert failed (non-blocking):', mailErr.message);
    }

    return res.status(201).json({ success: true, data: created, message: 'Refreshment report saved.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Failed to save refreshment report.' });
  }
};

exports.adminDeleteReport = async (req, res) => {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const deleted = await VendorRefreshmentReport.findOneAndDelete({ _id: req.params.id, unit });
    if (!deleted) return res.status(404).json({ success: false, message: 'Report not found.' });
    return res.json({ success: true, message: 'Refreshment report deleted.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Failed to delete report.' });
  }
};

exports.adminListPayments = async (req, res) => {
  try {
    const unit = req.query.unit || req.effectiveUnit || '3AB';
    const vendors = await Vendor.find({ unit }).select('name canteen payments').lean();
    const rows = [];
    vendors.forEach((v) => {
      (v.payments || []).forEach((p) => {
        rows.push({
          _id: p._id,
          vendorId: v._id,
          vendorName: v.name || 'Vendor',
          canteen: v.canteen || '',
          date: p.date,
          time: p.time || '',
          amount: Number(p.amount) || 0,
          reference: p.reference || '—',
          verified: Boolean(p.verified),
          verifiedAt: p.verifiedAt || null,
          createdAt: p.createdAt || p.date,
        });
      });
    });
    rows.sort((a, b) => new Date(b.createdAt || b.date).getTime() - new Date(a.createdAt || a.date).getTime());
    return res.json({ success: true, data: rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Failed to load billing reports.' });
  }
};

exports.adminVerifyPayment = async (req, res) => {
  try {
    const unit = req.body.unit || req.effectiveUnit || '3AB';
    const { vendorId, paymentId } = req.params;
    const verified = req.body?.verified !== undefined ? Boolean(req.body.verified) : true;

    const vendor = await Vendor.findOne({ _id: vendorId, unit });
    if (!vendor) return res.status(404).json({ success: false, message: 'Vendor account not found.' });

    const payment = vendor.payments.id(paymentId);
    if (!payment) return res.status(404).json({ success: false, message: 'Payment entry not found.' });

    payment.verified = verified;
    payment.verifiedBy = verified ? (req.user?._id || null) : null;
    payment.verifiedAt = verified ? new Date() : null;

    await vendor.save();
    return res.json({
      success: true,
      data: payment,
      message: verified ? 'Payment marked as verified.' : 'Payment reset to pending.',
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Failed to update verification status.' });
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
      if (!isStrongPassword(newPassword)) {
        return res.status(400).json({
          success: false,
          field: 'newPassword',
          message: PASSWORD_RULE_MESSAGE,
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
