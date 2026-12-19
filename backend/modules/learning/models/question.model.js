const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema(
  {
    unit: {
      type: String,
      enum: ['3AB', '62AB', 'SHARED'],
      default: 'SHARED',
      index: true,
    },
    subjectCode: {
      type: String,
      required: true,
      index: true,
    },
    subjectName: {
      type: String,
      required: true,
    },
    category: {
      type: String,
      enum: ['common', 'specialised'],
      required: true,
      index: true,
    },
    topic: {
      type: String,
      trim: true,
      default: 'General',
    },
    targetCert: {
      type: String,
      enum: ['both', 'B', 'C'],
      default: 'both',
      index: true,
    },
    targetYear: {
      type: String,
      enum: ['all', '1', '2', '3'],
      default: 'all',
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
    },
    questionText: {
      type: String,
      required: true,
      trim: true,
    },
    options: [
      {
        id: { type: String, required: true }, // 'A', 'B', 'C', 'D'
        text: { type: String, required: true, trim: true },
      },
    ],
    correctOption: {
      type: String,
      required: true,
      enum: ['A', 'B', 'C', 'D'],
    },
    explanation: {
      type: String,
      trim: true,
      default: '',
    },
    marks: {
      type: Number,
      default: 1,
    },
    source: {
      type: String,
      default: 'manual',
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LearningResource',
      default: null,
      index: true,
    },
    resourceTitle: {
      type: String,
      default: '',
    },
    isVerified: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
    },
  },
  {
    collection: 'learning_questions',
    timestamps: true,
  }
);

questionSchema.index({ unit: 1, subjectCode: 1, targetCert: 1, difficulty: 1 });

module.exports = mongoose.model('LearningQuestion', questionSchema);

