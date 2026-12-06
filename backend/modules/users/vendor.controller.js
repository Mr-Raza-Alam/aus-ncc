const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Vendor = require('./vendor.model');

const JWT_SECRET = process.env.JWT_SECRET || 'aus-ncc-jwt-secret-key-2026';

// Register Vendor
exports.registerVendor = async (req, res) => {
  try {
    const { unit, name, email, mobile, password } = req.body;

    if (!unit || !name || !email || !mobile || !password) {
      return res.status(400).json({ success: false, message: 'All registration fields are required.' });
    }

    const existingVendor = await Vendor.findOne({
      $or: [{ email: email.toLowerCase() }, { mobile: mobile.trim() }],
    });

    if (existingVendor) {
      return res.status(400).json({
        success: false,
        message: 'A vendor with this Email or Mobile number is already registered.',
      });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const vendor = new Vendor({
      unit,
      name: name.trim(),
      email: email.toLowerCase().trim(),
      mobile: mobile.trim(),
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

// Reset Password via Aadhaar Verification
exports.resetPasswordWithAadhaar = async (req, res) => {
  try {
    const { identifier, aadhaarNo, newPassword } = req.body;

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
