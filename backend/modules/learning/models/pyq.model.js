const mongoose = require('mongoose');

const pyqSchema = new mongoose.Schema(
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
    examType: {
      type: String,
      enum: ['B', 'C'],
      required: true,
      index: true,
    },
    year: {
      type: Number,
      required: true,
      index: true,
    },
    directorate: {
      type: String,
      default: 'NER Directorate',
      trim: true,
    },
    paperType: {
      type: String,
      enum: ['full_paper', 'common', 'specialised'],
      default: 'full_paper',
    },
    questionPaperUrl: {
      type: String,
      required: true,
    },
    answerKeyUrl: {
      type: String,
      default: '',
    },
    totalMarks: {
      type: Number,
      default: 350,
    },
    timeAllowedHours: {
      type: Number,
      default: null,
    },
    downloadCount: {
      type: Number,
      default: 0,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
    },
  },
  {
    collection: 'learning_pyqs',
    timestamps: true,
  }
);

pyqSchema.index({ unit: 1, examType: 1, year: -1 });

module.exports = mongoose.model('LearningPYQ', pyqSchema);

