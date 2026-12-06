const crypto = require('crypto');
const OtpToken = require('./otpToken.model');

const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
const MAX_OTP_ATTEMPTS = 4;
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds

function hashOtp(otp) {
  return crypto.createHash('sha256').update(String(otp).trim()).digest('hex');
}

/**
 * Generates a cryptographically random 4-digit OTP, stores its SHA-256 hash,
 * and enforces a 60-second resend cooldown.
 */
async function issueOtp({ email, purpose }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) {
    const err = new Error('A valid email address is required.');
    err.statusCode = 400;
    throw err;
  }

  const existing = await OtpToken.findOne({ email: cleanEmail, purpose });
  if (existing && existing.lastSentAt) {
    const elapsed = Date.now() - new Date(existing.lastSentAt).getTime();
    if (elapsed < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
      const err = new Error(`Please wait ${waitSec} second(s) before requesting a new OTP.`);
      err.statusCode = 429;
      throw err;
    }
  }

  const otp = crypto.randomInt(1000, 10000).toString();
  const otpHash = hashOtp(otp);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

  await OtpToken.findOneAndUpdate(
    { email: cleanEmail, purpose },
    {
      email: cleanEmail,
      purpose,
      otpHash,
      expiresAt,
      attempts: 0,
      lastSentAt: new Date(),
    },
    { upsert: true, new: true }
  );

  return { otp, expiresInMinutes: 5 };
}

/**
 * Verifies a 4-digit OTP against the stored SHA-256 hash.
 * Enforces 5-minute expiry, max 4 failed attempts, and clears the token on success or exhaustion.
 */
async function verifyOtp({ email, purpose, otp }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanOtp = String(otp || '').trim();

  if (!cleanEmail || !/^\d{4}$/.test(cleanOtp)) {
    const err = new Error('Please enter a valid 4-digit OTP.');
    err.statusCode = 400;
    throw err;
  }

  const record = await OtpToken.findOne({ email: cleanEmail, purpose });
  if (!record) {
    const err = new Error('No active OTP found for this email. Please request a new code.');
    err.statusCode = 400;
    throw err;
  }

  if (new Date(record.expiresAt).getTime() < Date.now()) {
    await OtpToken.deleteOne({ _id: record._id });
    const err = new Error('OTP has expired (5-minute limit). Please request a new code.');
    err.statusCode = 400;
    throw err;
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    await OtpToken.deleteOne({ _id: record._id });
    const err = new Error('Maximum OTP attempts exceeded. Please request a new code.');
    err.statusCode = 429;
    throw err;
  }

  const providedHash = hashOtp(cleanOtp);
  if (providedHash !== record.otpHash) {
    record.attempts += 1;
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await OtpToken.deleteOne({ _id: record._id });
      const err = new Error('Invalid OTP. Maximum attempts (4) exceeded — please request a new code.');
      err.statusCode = 429;
      throw err;
    }
    await record.save();
    const remaining = MAX_OTP_ATTEMPTS - record.attempts;
    const err = new Error(`Invalid OTP. ${remaining} attempt(s) remaining.`);
    err.statusCode = 400;
    throw err;
  }

  // Valid OTP — clear immediately after use
  await OtpToken.deleteOne({ _id: record._id });
  return true;
}

module.exports = { issueOtp, verifyOtp, OTP_EXPIRY_MS, MAX_OTP_ATTEMPTS };
