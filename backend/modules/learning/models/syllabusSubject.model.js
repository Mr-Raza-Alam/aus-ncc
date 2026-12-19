const mongoose = require('mongoose');

const topicSlotSchema = new mongoose.Schema(
  {
    topicCode: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    targetYear: {
      type: String,
      enum: ['1st Year', '2nd Year', '3rd Year', 'All Years'],
      required: true,
      default: 'All Years',
    },
    r2Key: {
      type: String,
      default: null,
      trim: true,
    },
    fileUrl: {
      type: String,
      default: null,
      trim: true,
    },
    fileName: {
      type: String,
      default: null,
      trim: true,
    },
    fileSizeKB: {
      type: Number,
      default: 0,
    },
    fileHash: {
      type: String,
      default: null,
      trim: true,
    },
    isCustom: {
      type: Boolean,
      default: false,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      default: null,
    },
    updatedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const syllabusSubjectSchema = new mongoose.Schema(
  {
    subjectCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    subjectName: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['Common', 'Specialised'],
      required: true,
      index: true,
    },
    order: {
      type: Number,
      required: true,
      default: 1,
    },
    topics: {
      type: [topicSlotSchema],
      default: [],
    },
  },
  {
    collection: 'syllabus_subjects',
    timestamps: true,
  }
);

syllabusSubjectSchema.index({ subjectCode: 1, 'topics.fileHash': 1 });

module.exports = mongoose.model('SyllabusSubject', syllabusSubjectSchema);
