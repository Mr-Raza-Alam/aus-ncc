const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const adminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true, select: false },
    roles: {
      type: [String],
      enum: ['lead_admin', 'cto', 'suo'],
      default: ['cto'],
    },
    unit: {
      type: String,
      required: true,
      enum: ['3AB', '62AB'],
      index: true,
    },
    designation: { type: String, trim: true },
    photoUrl: { type: String, default: '' },
    permissions: { type: [String], default: [] },
    permissionsConfigured: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['active', 'suspended', 'pending'],
      default: 'active',
    },
    mustChangePassword: { type: Boolean, default: false },
    inviteSent: { type: Boolean, default: true },
    inviteSentAt: { type: Date, default: null },
    profileCompleted: { type: Boolean, default: true },
    handoverAllowed: { type: Boolean, default: false },
    handoverEnabledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    handoverEnabledAt: { type: Date, default: null },
    handedOverFrom: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    handedOverTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    firstLoginAt: { type: Date, default: null },
  },
  {
    collection: 'admins',
    timestamps: true,
  }
);

/**
 * Pre-save hook — hash password when new or modified.
 */
adminSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();

  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err) {
    next(err);
  }
});

/**
 * Instance method — compare plaintext against hash.
 */
adminSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('Admin', adminSchema);

