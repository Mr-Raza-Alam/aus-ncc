const mongoose = require('mongoose');

const rankCandidateSchema = new mongoose.Schema(
  {
    cadetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cadet',
      required: true,
      index: true,
    },
    unit: {
      type: String,
      enum: ['3AB', '62AB'],
      default: '3AB',
      index: true,
    },
    cycleYear: {
      type: String,
      default: '2026-2027',
      index: true,
    },
    regimentalNo: {
      type: String,
      required: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    gender: {
      type: String,
      enum: ['SD', 'SW'],
      default: 'SD',
      index: true,
    },
    department: {
      type: String,
      trim: true,
    },
    admissionNo: {
      type: String,
      trim: true,
    },
    currentRank: {
      type: String,
      default: 'Cadet',
    },
    // CTO Allocated Rank
    allocatedRank: {
      type: String,
      enum: ['CPL', 'LCPL', 'Cadet'],
      default: 'Cadet',
    },
    promulgated: {
      type: Boolean,
      default: false,
    },
    promulgatedAt: {
      type: Date,
    },
    // Past Progress & Track Record
    attendancePercentage: {
      type: Number,
      default: null,
    },
    camps: {
      type: String,
      default: '',
      trim: true,
    },
    achievements: {
      type: String,
      default: '',
      trim: true,
    },
    // Round 1: Physical Evaluation
    r1Physical: {
      attended: { type: Boolean, default: true },
      activities: [
        {
          id: { type: String, required: true },
          name: { type: String, required: true },
          score: { type: Number, default: 0 },
          maxScore: { type: Number, default: 25 },
        },
      ],
      totalScore: { type: Number, default: 0 },
      evaluatedAt: { type: Date },
    },
    // Round 2: Interview Evaluation
    r2Interview: {
      attended: { type: Boolean, default: true },
      marks: { type: Number, default: 0 },
      maxMarks: { type: Number, default: 50 },
      notes: { type: String, default: '', trim: true },
      evaluatedAt: { type: Date },
    },
    // Total Merit Score: R1 + R2
    totalMeritScore: {
      type: Number,
      default: 0,
      index: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
    },
  },
  {
    collection: 'selection_rank_candidates',
    timestamps: true,
  }
);

rankCandidateSchema.index({ cadetId: 1, cycleYear: 1 }, { unique: true });

module.exports = mongoose.model('RankCandidate', rankCandidateSchema);

