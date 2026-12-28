const mongoose = require('mongoose');

const SIX_MONTHS_SECONDS = 180 * 24 * 60 * 60; // 180 days TTL

const cadetNoteSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cadet',
      required: true,
      index: true,
    },
    unit: {
      type: String,
      required: true,
      enum: ['3AB', '62AB'],
      index: true,
    },
    date: {
      type: String, // YYYY-MM-DD in IST
      required: true,
    },
    learned: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    reflection: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    pinned: {
      type: Boolean,
      default: false,
      index: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      expires: SIX_MONTHS_SECONDS,
    },
  },
  {
    collection: 'cadet_notes',
  }
);

cadetNoteSchema.index({ userId: 1, date: -1, createdAt: -1 });

module.exports = mongoose.model('CadetNote', cadetNoteSchema);
