const mongoose = require('mongoose');

const submissionSchema = new mongoose.Schema(
  {
    testId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LearningTest',
      required: true,
      index: true,
    },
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
    regimentalNo: {
      type: String,
      required: true,
      trim: true,
    },
    cadetName: {
      type: String,
      required: true,
      trim: true,
    },
    year: {
      type: Number,
      default: 2,
    },
    gender: {
      type: String,
      enum: ['SD', 'SW'],
      default: 'SD',
    },
    department: {
      type: String,
      trim: true,
    },
    answers: [
      {
        questionId: { type: mongoose.Schema.Types.ObjectId },
        selectedOption: { type: String }, // 'A', 'B', 'C', 'D' or null if skipped
        isCorrect: { type: Boolean, default: false },
        marksAwarded: { type: Number, default: 0 },
      },
    ],
    totalScore: {
      type: Number,
      default: 0,
      index: true,
    },
    maxScore: {
      type: Number,
      default: 50,
    },
    percentage: {
      type: Number,
      default: 0,
    },
    isPassed: {
      type: Boolean,
      default: false,
    },
    // Surveillance & Anti-Cheat Audit
    tabSwitchCount: {
      type: Number,
      default: 0,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
    submissionReason: {
      type: String,
      enum: ['cadet_submit', 'time_expired', 'violation_auto_submit'],
      default: 'cadet_submit',
    },
  },
  {
    collection: 'learning_test_submissions',
    timestamps: true,
  }
);

submissionSchema.index({ testId: 1, cadetId: 1 });
submissionSchema.index({ unit: 1, testId: 1, totalScore: -1 });

module.exports = mongoose.model('LearningTestSubmission', submissionSchema);

