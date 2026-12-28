const mongoose = require('mongoose');

const eventScheduleSchema = new mongoose.Schema(
  {
    unit: {
      type: String,
      required: true,
      index: true,
    },
    key: {
      type: String,
      default: '',
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    category: {
      type: String,
      enum: ['CEREMONIAL', 'PROTOCOL', 'SSCD', 'TRAINING_SPORTS'],
      required: true,
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    day: {
      type: Number,
      required: true,
      min: 1,
      max: 31,
    },
    year: {
      type: Number,
      default: null, // null when repeatYearly is true
    },
    repeatYearly: {
      type: Boolean,
      default: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      default: null,
    },
  },
  { timestamps: true }
);

eventScheduleSchema.index({ unit: 1, category: 1, month: 1, day: 1 });

module.exports = mongoose.model('EventSchedule', eventScheduleSchema);
