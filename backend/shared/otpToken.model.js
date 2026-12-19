const mongoose = require('mongoose');

const otpTokenSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    purpose: {
      type: String,
      required: true,
      enum: ['cadet_register', 'candidate_register', 'vendor_register', 'vendor_forgot'],
      index: true,
    },
    otpHash: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // MongoDB TTL index automatically purges expired tokens
    },
    attempts: {
      type: Number,
      default: 0,
    },
    lastSentAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'otp_tokens',
    timestamps: true,
  }
);

otpTokenSchema.index({ email: 1, purpose: 1 }, { unique: true });

module.exports = mongoose.model('OtpToken', otpTokenSchema);
