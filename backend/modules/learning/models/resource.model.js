const mongoose = require('mongoose');

const resourceSchema = new mongoose.Schema(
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
    resourceType: {
      type: String,
      enum: ['syllabus', 'study_material', 'handbook'],
      default: 'study_material',
      index: true,
    },
    isMasterSyllabus: {
      type: Boolean,
      default: false,
      index: true,
    },
    category: {
      type: String,
      enum: ['common', 'specialised', 'all', 'syllabus'],
      default: 'common',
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
    topic: {
      type: String,
      trim: true,
      default: 'General Overview',
    },
    targetYear: {
      type: String,
      enum: ['all', '1', '2', '3'],
      default: 'all',
      index: true,
    },
    targetCert: {
      type: String,
      enum: ['all', 'B', 'C'],
      default: 'all',
    },
    fileUrl: {
      type: String,
      required: true,
    },
    fileName: {
      type: String,
      default: 'study_material.pdf',
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    fileType: {
      type: String,
      default: 'pdf',
    },
    downloadCount: {
      type: Number,
      default: 0,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
    },
    status: {
      type: String,
      enum: ['published', 'draft', 'archived'],
      default: 'published',
    },
  },
  {
    collection: 'learning_resources',
    timestamps: true,
  }
);

resourceSchema.index({ unit: 1, subjectCode: 1, targetYear: 1 });

module.exports = mongoose.model('LearningResource', resourceSchema);

