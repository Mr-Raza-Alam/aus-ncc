const mongoose = require('mongoose');

const galleryGlimpseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    r2Key: { type: String, default: null, trim: true },
    fileUrl: { type: String, required: true, trim: true },
    order: { type: Number, default: 0, index: true },
    isVisible: { type: Boolean, default: true, index: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
  },
  { collection: 'gallery_glimpses', timestamps: true }
);

const galleryCampSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    subtitle: { type: String, default: '', trim: true, maxlength: 120 },
    badge: { type: String, default: '', trim: true, maxlength: 40 },
    desc: { type: String, default: '', trim: true, maxlength: 500 },
    purpose: { type: String, default: '', trim: true, maxlength: 500 },
    benefits: { type: String, default: '', trim: true, maxlength: 500 },
    coverR2Key: { type: String, default: null, trim: true },
    coverUrl: { type: String, required: true, trim: true },
    gallery: [
      {
        r2Key: { type: String, default: null, trim: true },
        fileUrl: { type: String, required: true, trim: true },
      },
    ],
    socialLinks: {
      instagram: { type: String, default: '', trim: true },
      twitter: { type: String, default: '', trim: true },
    },
    order: { type: Number, default: 0, index: true },
    isVisible: { type: Boolean, default: true, index: true },
  },
  { collection: 'gallery_camps', timestamps: true }
);

const galleryReviewSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    rank: { type: String, default: 'Cadet', trim: true, maxlength: 60 },
    unit: { type: String, default: '3 Assam Bn NCC (SD)', trim: true, maxlength: 60 },
    year: { type: String, default: '', trim: true, maxlength: 30 },
    camp: { type: String, default: '', trim: true, maxlength: 80 },
    achievement: { type: String, default: '', trim: true, maxlength: 120 },
    submittedByCadetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Cadet', default: null, index: true },
    comment: { type: String, required: true, trim: true, maxlength: 250 },
    status: {
      type: String,
      enum: ['featured', 'pending', 'hidden'],
      default: 'pending',
      index: true,
    },
    order: { type: Number, default: 0 },
  },
  { collection: 'gallery_reviews', timestamps: true }
);

const GalleryGlimpse = mongoose.model('GalleryGlimpse', galleryGlimpseSchema);
const GalleryCamp = mongoose.model('GalleryCamp', galleryCampSchema);
const GalleryReview = mongoose.model('GalleryReview', galleryReviewSchema);

module.exports = { GalleryGlimpse, GalleryCamp, GalleryReview };
