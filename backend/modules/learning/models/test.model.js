const mongoose = require('mongoose');

const testSchema = new mongoose.Schema(
  {
    unit: {
      type: String,
      enum: ['3AB', '62AB'],
      default: '3AB',
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    type: {
      type: String,
      enum: ['mock', 'mock_test', 'unit_test', 'cert_exam'],
      default: 'unit_test',
      index: true,
    },
    targetYear: {
      type: String,
      enum: ['all', '1', '2', '3'],
      default: '2',
      index: true,
    },
    targetCert: {
      type: String,
      enum: ['both', 'B', 'C'],
      default: 'B',
      index: true,
    },
    subjectCode: {
      type: String,
      default: 'all',
      index: true,
    },
    subjectCodes: [{ type: String }], // Array of subject codes for modular cluster tests
    scopeMode: {
      type: String,
      enum: ['full', 'cluster', 'single'],
      default: 'full',
    },
    subjectName: {
      type: String,
      default: 'Full Syllabus (Combined)',
    },
    durationMinutes: {
      type: Number,
      default: 60,
    },
    totalMarks: {
      type: Number,
      default: 50,
    },
    passPercentage: {
      type: Number,
      default: 50,
    },
    // Scheduling window
    schedule: {
      startDate: { type: Date },
      endDate: { type: Date },
      isActive: { type: Boolean, default: true },
    },
    // Questions included in this test
    questions: [
      {
        questionId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'LearningQuestion',
        },
        questionText: { type: String, required: true },
        options: [
          {
            id: { type: String, required: true },
            text: { type: String, required: true },
          },
        ],
        correctOption: { type: String, required: true },
        marks: { type: Number, default: 1 },
        subjectCode: { type: String, default: 'NCC_GEN' },
        subjectName: { type: String, default: 'NCC General' },
      },
    ],
    // Surveillance & Anti-Cheat Settings
    antiCheat: {
      shuffleQuestions: { type: Boolean, default: true },
      shuffleOptions: { type: Boolean, default: true },
      maxTabSwitches: { type: Number, default: 3 },
      autoSubmitOnExpiry: { type: Boolean, default: true },
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'closed'],
      default: 'published',
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
    },
  },
  {
    collection: 'learning_tests',
    timestamps: true,
  }
);

testSchema.index({ unit: 1, type: 1, status: 1 });

module.exports = mongoose.model('LearningTest', testSchema);

