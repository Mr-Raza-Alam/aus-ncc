const mongoose = require('mongoose');

const campRecordSchema = new mongoose.Schema(
  {
    unit: {
      type: String,
      required: true,
      enum: ['3AB', '62AB'],
      index: true,
    },
    cadetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cadet',
      required: true,
      index: true,
    },
    regimentalNo: { type: String, required: true, trim: true, index: true },
    name: { type: String, required: true },
    wing: { type: String, enum: ['SD', 'SW'], default: 'SD' },
    department: { type: String, default: '' },
    year: { type: mongoose.Schema.Types.Mixed, default: 2 },
    campName: { type: String, required: true, trim: true },
    campType: {
      type: String,
      default: 'ANNUAL_TRAINING',
    },
    yearAttended: { type: Number, required: true, default: () => new Date().getFullYear() },
    location: { type: String, default: 'Silchar' },
    datesRange: { type: String, default: '' }, // e.g. "12/10/2024 to 22/10/2024"
    experience: { type: String, default: '' }, // Cadet reflection/feedback on training
    certificateNo: { type: String, default: '' },
    roleOrDuty: { type: String, default: '' }, // e.g. "Camp Senior", "Quarter Guard", "Mess In-charge"
    achievements: { type: String, default: '' }, // e.g. "Best Firer Gold Medal", "Cultural Winner"
    isPastCampClaim: { type: Boolean, default: false }, // true if logged via pre-portal self-declaration
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'verified',
      index: true,
    },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    rejectionReason: { type: String, default: '' },
    campNoticeId: { type: mongoose.Schema.Types.ObjectId, ref: 'CampNotice' },
  },
  {
    timestamps: true,
    collection: 'camp_records',
  }
);

campRecordSchema.index({ unit: 1, cadetId: 1 });
campRecordSchema.index({ unit: 1, verificationStatus: 1 });

module.exports = mongoose.model('CampRecord', campRecordSchema);

