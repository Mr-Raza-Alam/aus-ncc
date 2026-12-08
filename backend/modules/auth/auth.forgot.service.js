const jwt = require('jsonwebtoken');
const Cadet = require('../users/cadet.model');
const Admin = require('../users/admin.model');

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function createFieldError(message, statusCode, field) {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (field) error.field = field;
  return error;
}

function isSameCalendarDate(dateA, dateB) {
  const a = new Date(dateA);
  const b = new Date(dateB);
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return false;
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

/**
 * Step 1 (Cadet 2-Step Forgot Password):
 * Verifies Regimental No. + Date of Birth against Cadet records.
 * Returns field-specific errors and a short-lived signed resetToken on success.
 */
async function verifyCadetIdentityForReset({ regimentalNo, dob, unit }) {
  const cleanRegt = String(regimentalNo || '').trim();
  if (!cleanRegt) {
    throw createFieldError('Regimental No. is required.', 400, 'regimentalNo');
  }
  if (!dob) {
    throw createFieldError('Date of Birth is required.', 400, 'dob');
  }

  const query = {
    regimentalNo: { $regex: new RegExp(`^${escapeRegex(cleanRegt)}$`, 'i') },
  };
  if (unit === '3AB' || unit === '62AB') {
    query.unit = unit;
  }

  const cadet = await Cadet.findOne(query);
  if (!cadet) {
    throw createFieldError(
      'Invalid Regimental No. No cadet pre-record matches this number.',
      404,
      'regimentalNo'
    );
  }

  if (!cadet.dob) {
    throw createFieldError(
      'Date of Birth is not registered for this cadet record. Please contact your unit CTO.',
      400,
      'dob'
    );
  }

  if (!isSameCalendarDate(dob, cadet.dob)) {
    throw createFieldError(
      'Incorrect Date of Birth. It does not match our record for this Regimental No.',
      401,
      'dob'
    );
  }

  const resetToken = jwt.sign(
    { id: cadet._id, purpose: 'cadet_pw_reset', unit: cadet.unit },
    process.env.JWT_SECRET,
    { expiresIn: '10m' }
  );

  return {
    resetToken,
    cadet: {
      name: cadet.name,
      regimentalNo: cadet.regimentalNo,
      unit: cadet.unit,
    },
  };
}

/**
 * Step 2 (Cadet 2-Step Forgot Password):
 * Updates the cadet password using the verified short-lived resetToken.
 */
async function resetCadetPasswordWithToken({ resetToken, newPassword }) {
  if (!resetToken) {
    throw createFieldError('Verification session is missing. Please verify your Regimental No. and DOB again.', 400);
  }
  if (!newPassword || newPassword.length < 8) {
    throw createFieldError('New password must be at least 8 characters long.', 400, 'newPassword');
  }

  let decoded;
  try {
    decoded = jwt.verify(resetToken, process.env.JWT_SECRET);
  } catch {
    throw createFieldError('Verification expired. Please verify your Regimental No. and DOB again.', 401);
  }

  if (decoded.purpose !== 'cadet_pw_reset' || !decoded.id) {
    throw createFieldError('Invalid verification token.', 401);
  }

  const cadet = await Cadet.findById(decoded.id);
  if (!cadet) {
    throw createFieldError('Cadet record not found.', 404);
  }

  cadet.password = newPassword; // pre-save hook will hash
  cadet.mustChangePassword = false;
  await cadet.save();

  return {
    message: 'Password has been reset successfully. Redirecting to Cadet Login…',
    unit: cadet.unit,
  };
}

/**
 * Legacy single-step recovery fallback (kept for compatibility).
 */
async function forgotPassword({ identifier, dob, newPassword }) {
  if (!identifier || !dob || !newPassword) {
    throw createFieldError(
      'Identifier (Regimental No. or Email), Date of Birth, and New Password are required.',
      400
    );
  }

  const raw = identifier.trim();
  const normalised = raw.toLowerCase();

  const cadetQuery = raw.includes('@')
    ? { email: normalised }
    : { regimentalNo: { $regex: new RegExp(`^${escapeRegex(raw)}$`, 'i') } };

  let user = await Cadet.findOne(cadetQuery);

  if (!user && raw.includes('@')) {
    user = await Admin.findOne({ email: normalised });
  }

  if (!user) {
    throw createFieldError('No user account found matching this identifier.', 404, 'regimentalNo');
  }

  if (!user.dob) {
    throw createFieldError(
      'Date of Birth is not registered for this account. Please contact your unit CTO.',
      400,
      'dob'
    );
  }

  if (!isSameCalendarDate(dob, user.dob)) {
    throw createFieldError(
      'Verification failed: Date of Birth does not match our unit records.',
      401,
      'dob'
    );
  }

  user.password = newPassword;
  user.mustChangePassword = false;
  await user.save();

  return { message: 'Password has been reset successfully. You can now log in with your new password.' };
}

module.exports = {
  verifyCadetIdentityForReset,
  resetCadetPasswordWithToken,
  forgotPassword,
};
