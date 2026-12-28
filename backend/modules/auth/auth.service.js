const jwt = require('jsonwebtoken');
const Admin = require('../users/admin.model');
const Cadet = require('../users/cadet.model');
const { issueOtp, verifyOtp } = require('../../shared/otp');
const { sendOtpEmail } = require('../../shared/mailer');
const { logAudit } = require('../../shared/audit');

/**
 * Generates a signed JWT for the given user (Admin or Cadet).
 */
function generateToken(user, userType = 'cadet') {
  const payload = {
    id: user._id,
    userType,
    roles: user.roles,
    unit: user.unit,
  };

  // Only cadets hold ranks (SUO, JUO, CSM, etc.). Admins & CTOs hold appointments/designations.
  if (userType === 'cadet' && user.rank) {
    payload.rank = user.rank;
  }

  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

/**
 * Authenticates a user by email, regimentalNo, or admissionNo.
 * Checks Admin collection first (officers/admins), then Cadet collection.
 * Returns the user object and a signed JWT.
 */
async function loginUser({ identifier, password }) {
  if (!identifier || !password) {
    const err = new Error('Identifier and password are required.');
    err.statusCode = 400;
    throw err;
  }

  const raw = identifier.trim();
  const normalised = raw.toLowerCase();

  let user = null;
  let userType = 'admin';

  // 1. If email format, check Admin collection first
  if (raw.includes('@')) {
    user = await Admin.findOne({ email: normalised }).select('+password');
  }

  // 2. If not found in Admin, check Cadet collection (regimentalNo, admissionNo, or email)
  if (!user) {
    userType = 'cadet';
    user = await Cadet.findOne({
      $or: [
        { regimentalNo: { $regex: new RegExp(`^${escapeRegex(raw)}$`, 'i') } },
        { admissionNo: { $regex: new RegExp(`^${escapeRegex(raw)}$`, 'i') } },
        { email: normalised },
      ],
    }).select('+password');
  }

  // 3. Fallback: If still not found and raw did not have '@', check Admin as fallback
  if (!user && !raw.includes('@')) {
    user = await Admin.findOne({ email: normalised }).select('+password');
    if (user) userType = 'admin';
  }

  if (!user) {
    const err = new Error('Invalid credentials.');
    err.statusCode = 401;
    throw err;
  }

  if (user.status === 'suspended') {
    const err = new Error('Account suspended. Contact your CTO.');
    err.statusCode = 403;
    throw err;
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    const err = new Error('Invalid credentials.');
    err.statusCode = 401;
    throw err;
  }

  // Option A handover completion: activate incoming officer on first login and suspend outgoing officer
  if (userType === 'admin' && (!user.firstLoginAt || user.status === 'pending')) {
    user.firstLoginAt = user.firstLoginAt || new Date();
    if (user.status === 'pending') {
      user.status = 'active';
    }
    await user.save();

    if (user.handedOverFrom) {
      const outgoing = await Admin.findByIdAndUpdate(
        user.handedOverFrom,
        { $set: { status: 'suspended', handoverAllowed: false } },
        { new: true }
      );
      if (outgoing) {
        await logAudit({
          action: 'COMPLETE_HANDOVER',
          entity: 'Admin',
          entityId: user._id,
          changedBy: user._id,
          unit: user.unit,
          metadata: {
            outgoingId: outgoing._id,
            outgoingEmail: outgoing.email,
            incomingEmail: user.email,
          },
        });
      }
    }
  }

  const token = generateToken(user, userType);

  // Strip password from returned user object
  const userObj = user.toObject();
  delete userObj.password;
  userObj.userType = userType;

  return { user: userObj, token };
}

/**
 * Changes a user's password after verifying the current one.
 */
async function changePassword({ userId, currentPassword, newPassword }) {
  if (!currentPassword || !newPassword) {
    const err = new Error('Current password and new password are required.');
    err.statusCode = 400;
    throw err;
  }

  if (newPassword.length < 6) {
    const err = new Error('New password must be at least 6 characters.');
    err.statusCode = 400;
    throw err;
  }

  // Check Admin first, then Cadet
  let user = await Admin.findById(userId).select('+password');
  if (!user) {
    user = await Cadet.findById(userId).select('+password');
  }

  if (!user) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    const err = new Error('Current password is incorrect.');
    err.statusCode = 400;
    throw err;
  }

  user.password = newPassword; // pre-save hook will hash
  user.mustChangePassword = false;
  await user.save();

  return { message: 'Password changed successfully.' };
}

/**
 * Sends a 4-digit Email OTP for first-time Cadet registration / pre-record activation.
 */
async function sendCadetRegistrationOtp({ regimentalNo, name, email, unit }) {
  if (!regimentalNo || !name || !email) {
    const err = new Error('Regimental No., Cadet Name, and Email-ID are required.');
    err.statusCode = 400;
    throw err;
  }

  const rawRegt = regimentalNo.trim();
  const cleanEmail = email.trim().toLowerCase();
  const targetUnit = unit === '62AB' ? '62AB' : '3AB';

  // Check if pre-enrolled or already registered in this unit
  const cadet = await Cadet.findOne({
    unit: targetUnit,
    regimentalNo: { $regex: new RegExp(`^${escapeRegex(rawRegt)}$`, 'i') },
  });

  if (cadet) {
    if (cadet.emailVerified || cadet.profileCompleted) {
      const err = new Error(
        `Regimental No. ${rawRegt} is already activated. Please sign in via Registered Cadet Login.`
      );
      err.statusCode = 409;
      throw err;
    }

    // Verify pre-record name matches (if pre-enrolled by CTO)
    if (cadet.name && cadet.name.trim().toLowerCase() !== name.trim().toLowerCase()) {
      const err = new Error(
        'Cadet Name does not match our unit pre-record for this Regimental No. Please verify or contact your CTO.'
      );
      err.statusCode = 403;
      throw err;
    }
  }

  // Ensure email isn't already taken by a different cadet
  const existingEmailCadet = await Cadet.findOne({ email: cleanEmail });
  if (existingEmailCadet && (!cadet || existingEmailCadet._id.toString() !== cadet._id.toString())) {
    const err = new Error('This Email-ID is already linked to another cadet account.');
    err.statusCode = 409;
    throw err;
  }

  const { otp, expiresInMinutes } = await issueOtp({
    email: cleanEmail,
    purpose: 'cadet_register',
  });

  await sendOtpEmail({
    to: cleanEmail,
    name: name.trim(),
    otp,
    purposeLabel: 'NCC Cadet Portal Registration',
  });

  return {
    message: `A 4-digit verification code has been sent to ${cleanEmail}.`,
    expiresInMinutes,
  };
}

/**
 * Registers or activates a pre-enrolled cadet account (requires 4-digit Email OTP).
 */
async function registerCadet({ regimentalNo, name, department, email, password, otp, unit }) {
  if (!regimentalNo || !name || !email || !password) {
    const err = new Error('Regimental No., Cadet Name, Email-ID, and Password are required.');
    err.statusCode = 400;
    throw err;
  }

  if (!otp) {
    const err = new Error('4-digit Email OTP is required to activate your cadet account.');
    err.statusCode = 400;
    throw err;
  }

  const rawRegt = regimentalNo.trim();
  const rawEmail = email.trim().toLowerCase();
  const targetUnit = unit === '62AB' ? '62AB' : '3AB';

  // Find if already exists in Cadet database (e.g. pre-recorded in nominal roll)
  let cadet = await Cadet.findOne({
    unit: targetUnit,
    regimentalNo: { $regex: new RegExp(`^${escapeRegex(rawRegt)}$`, 'i') },
  }).select('+password');

  if (cadet) {
    if (cadet.emailVerified || cadet.profileCompleted) {
      const err = new Error(
        `Regimental No. ${rawRegt} is already activated. Please sign in via Registered Cadet Login.`
      );
      err.statusCode = 409;
      throw err;
    }

    if (cadet.name && cadet.name.trim().toLowerCase() !== name.trim().toLowerCase()) {
      const err = new Error(
        'Cadet Name does not match our unit pre-record for this Regimental No. Please verify or contact your CTO.'
      );
      err.statusCode = 403;
      throw err;
    }
  }

  // Ensure email isn't already taken by a different cadet
  const existingEmailCadet = await Cadet.findOne({ email: rawEmail });
  if (existingEmailCadet && (!cadet || existingEmailCadet._id.toString() !== cadet._id.toString())) {
    const err = new Error('This Email-ID is already linked to another cadet account.');
    err.statusCode = 409;
    throw err;
  }

  // Verify 4-digit Email OTP
  await verifyOtp({
    email: rawEmail,
    purpose: 'cadet_register',
    otp,
  });

  if (cadet) {
    cadet.name = name.trim();
    if (department) cadet.department = department.trim();
    cadet.email = rawEmail;
    cadet.emailVerified = true;
    cadet.password = password; // pre-save hook will hash
    cadet.mustChangePassword = false;
    cadet.status = 'active';
    await cadet.save();
  } else {
    // Register as new cadet record
    cadet = new Cadet({
      name: name.trim(),
      regimentalNo: rawRegt,
      department: department ? department.trim() : '',
      email: rawEmail,
      emailVerified: true,
      password,
      unit: targetUnit,
      gender: targetUnit === '62AB' ? 'SW' : 'SD',
      roles: ['ncc-cdt'],
      rank: 'Cadet',
      status: 'active',
      mustChangePassword: false,
      profileCompleted: false,
    });
    await cadet.save();
  }

  const token = generateToken(cadet, 'cadet');
  const userObj = cadet.toObject();
  delete userObj.password;
  userObj.userType = 'cadet';

  return { user: userObj, token };
}

/**
 * Escape special regex characters in a string.
 */
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = { loginUser, sendCadetRegistrationOtp, registerCadet, changePassword, generateToken };
