const crypto = require('crypto');
const { GalleryGlimpse, GalleryCamp, GalleryReview } = require('./gallery.model');
const { getPresignedUploadUrl, getPublicUrl, deleteFile } = require('../../shared/storage');

const MAX_FEATURED_REVIEWS = 20;

function extFromMime(mimeType = 'image/jpeg', fileName = '') {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  const match = String(fileName).toLowerCase().match(/\.(jpe?g|png|webp)$/);
  if (match) return match[1] === 'jpeg' ? 'jpg' : match[1];
  return 'jpg';
}

async function safeDeleteR2(r2Key) {
  if (!r2Key) return;
  try {
    await deleteFile(r2Key);
  } catch (err) {
    console.warn(`[WARN] R2 delete skipped for ${r2Key}:`, err.message);
  }
}

// ── Public Showcase (Landing Page — No Auth Required) ───────────────────────
async function getPublicShowcase() {
  const [glimpses, camps, reviews] = await Promise.all([
    GalleryGlimpse.find({ isVisible: true }).sort({ order: 1, createdAt: 1 }).lean(),
    GalleryCamp.find({ isVisible: true }).sort({ order: 1, createdAt: 1 }).lean(),
    GalleryReview.find({ status: 'featured' })
      .sort({ order: 1, updatedAt: -1 })
      .limit(MAX_FEATURED_REVIEWS)
      .lean(),
  ]);

  return {
    glimpses: glimpses.map((g) => ({
      id: g._id,
      file: g.fileUrl,
      title: g.title,
    })),
    camps: camps.map((c) => ({
      id: c.slug || c._id,
      title: c.title,
      subtitle: c.subtitle,
      badge: c.badge,
      desc: c.desc,
      purpose: c.purpose,
      benefits: c.benefits,
      img: c.coverUrl,
      gallery: (c.gallery || []).map((item) => item.fileUrl),
      socialLinks: c.socialLinks || { instagram: '', twitter: '' },
    })),
    reviews: reviews.map((r) => ({
      id: r._id,
      name: r.name,
      rank: r.rank,
      unit: r.unit,
      year: r.year,
      camp: r.camp,
      comment: r.comment,
    })),
  };
}

// ── Presigned R2 Upload URL for Gallery Images ──────────────────────────────
async function createGalleryUploadUrl({ folder = 'glimpses', campSlug = 'camp', mimeType = 'image/jpeg', fileName = '' }) {
  const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (!allowedMimes.includes(String(mimeType).toLowerCase())) {
    const err = new Error('Only JPG, PNG, or WebP images are allowed.');
    err.statusCode = 400;
    throw err;
  }

  const ext = extFromMime(mimeType, fileName);
  const id = crypto.randomUUID();
  const safeSlug = String(campSlug || 'camp').toLowerCase().replace(/[^a-z0-9-_]/g, '') || 'camp';
  const r2Key =
    folder === 'camps'
      ? `site-assets/camps/${safeSlug}/${id}.${ext}`
      : `site-assets/glimpses/${id}.${ext}`;

  return getPresignedUploadUrl(r2Key, mimeType, 120);
}

// ── Tab 1: Glimpses ─────────────────────────────────────────────────────────
async function listGlimpses() {
  return GalleryGlimpse.find().sort({ order: 1, createdAt: 1 }).lean();
}

async function createGlimpse(payload, user) {
  const count = await GalleryGlimpse.countDocuments();
  const fileUrl = payload.fileUrl || (payload.r2Key ? getPublicUrl(payload.r2Key) : '');
  if (!fileUrl) {
    const err = new Error('Image fileUrl or r2Key is required.');
    err.statusCode = 400;
    throw err;
  }

  return GalleryGlimpse.create({
    title: String(payload.title || '').trim(),
    r2Key: payload.r2Key || null,
    fileUrl,
    order: payload.order !== undefined ? Number(payload.order) : count + 1,
    isVisible: payload.isVisible !== undefined ? Boolean(payload.isVisible) : true,
    uploadedBy: user?._id || null,
  });
}

async function updateGlimpse(id, payload) {
  const item = await GalleryGlimpse.findById(id);
  if (!item) {
    const err = new Error('Glimpse photo not found.');
    err.statusCode = 404;
    throw err;
  }

  if (payload.title !== undefined) item.title = String(payload.title).trim();
  if (payload.isVisible !== undefined) item.isVisible = Boolean(payload.isVisible);
  if (payload.order !== undefined) item.order = Number(payload.order);

  // Replace image in R2 — delete old file first
  if (payload.r2Key && payload.r2Key !== item.r2Key) {
    await safeDeleteR2(item.r2Key);
    item.r2Key = payload.r2Key;
    item.fileUrl = payload.fileUrl || getPublicUrl(payload.r2Key);
  }

  await item.save();
  return item;
}

async function reorderGlimpse(id, direction) {
  const items = await GalleryGlimpse.find().sort({ order: 1, createdAt: 1 });
  const idx = items.findIndex((i) => String(i._id) === String(id));
  if (idx < 0) {
    const err = new Error('Glimpse photo not found.');
    err.statusCode = 404;
    throw err;
  }

  const swapIdx = direction === 'prev' ? idx - 1 : idx + 1;
  if (swapIdx >= 0 && swapIdx < items.length) {
    const temp = items[idx];
    items[idx] = items[swapIdx];
    items[swapIdx] = temp;
    await Promise.all(
      items.map((doc, i) => GalleryGlimpse.findByIdAndUpdate(doc._id, { order: i + 1 }))
    );
  }

  return listGlimpses();
}

async function deleteGlimpse(id) {
  const item = await GalleryGlimpse.findById(id);
  if (!item) {
    const err = new Error('Glimpse photo not found.');
    err.statusCode = 404;
    throw err;
  }

  await safeDeleteR2(item.r2Key);
  await GalleryGlimpse.findByIdAndDelete(id);
  return { success: true, message: 'Glimpse photo deleted.' };
}

// ── Tab 2: Camps & Adventure ────────────────────────────────────────────────
async function listCamps() {
  return GalleryCamp.find().sort({ order: 1, createdAt: 1 }).lean();
}

async function createCamp(payload) {
  const count = await GalleryCamp.countDocuments();
  const slug = String(payload.slug || payload.title || `camp-${Date.now()}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const coverUrl = payload.coverUrl || (payload.coverR2Key ? getPublicUrl(payload.coverR2Key) : '');
  if (!coverUrl) {
    const err = new Error('Cover photo is required.');
    err.statusCode = 400;
    throw err;
  }

  return GalleryCamp.create({
    slug,
    title: String(payload.title || '').trim(),
    subtitle: String(payload.subtitle || '').trim(),
    badge: String(payload.badge || '').trim(),
    desc: String(payload.desc || '').trim(),
    purpose: String(payload.purpose || '').trim(),
    benefits: String(payload.benefits || '').trim(),
    coverR2Key: payload.coverR2Key || null,
    coverUrl,
    gallery: payload.gallery || [{ r2Key: payload.coverR2Key || null, fileUrl: coverUrl }],
    socialLinks: {
      instagram: String(payload.socialLinks?.instagram || '').trim(),
      twitter: String(payload.socialLinks?.twitter || '').trim(),
    },
    order: count + 1,
    isVisible: payload.isVisible !== undefined ? Boolean(payload.isVisible) : true,
  });
}

async function updateCamp(id, payload) {
  const camp = await GalleryCamp.findById(id);
  if (!camp) {
    const err = new Error('Camp card not found.');
    err.statusCode = 404;
    throw err;
  }

  ['title', 'subtitle', 'badge', 'desc', 'purpose', 'benefits'].forEach((field) => {
    if (payload[field] !== undefined) camp[field] = String(payload[field]).trim();
  });

  if (payload.isVisible !== undefined) camp.isVisible = Boolean(payload.isVisible);
  if (payload.socialLinks) {
    camp.socialLinks = {
      instagram: String(payload.socialLinks.instagram || '').trim(),
      twitter: String(payload.socialLinks.twitter || '').trim(),
    };
  }

  if (payload.coverR2Key && payload.coverR2Key !== camp.coverR2Key) {
    await safeDeleteR2(camp.coverR2Key);
    camp.coverR2Key = payload.coverR2Key;
    camp.coverUrl = payload.coverUrl || getPublicUrl(payload.coverR2Key);
  }

  if (Array.isArray(payload.addGalleryImages) && payload.addGalleryImages.length > 0) {
    for (const img of payload.addGalleryImages) {
      camp.gallery.push({
        r2Key: img.r2Key || null,
        fileUrl: img.fileUrl || getPublicUrl(img.r2Key),
      });
    }
  }

  if (payload.removeGalleryKeyOrUrl) {
    const target = payload.removeGalleryKeyOrUrl;
    const match = camp.gallery.find((g) => g.r2Key === target || g.fileUrl === target);
    if (match) {
      await safeDeleteR2(match.r2Key);
      camp.gallery = camp.gallery.filter((g) => g !== match);
    }
  }

  await camp.save();
  return camp;
}

async function deleteCamp(id) {
  const camp = await GalleryCamp.findById(id);
  if (!camp) {
    const err = new Error('Camp card not found.');
    err.statusCode = 404;
    throw err;
  }

  await safeDeleteR2(camp.coverR2Key);
  for (const g of camp.gallery || []) {
    if (g.r2Key && g.r2Key !== camp.coverR2Key) {
      await safeDeleteR2(g.r2Key);
    }
  }

  await GalleryCamp.findByIdAndDelete(id);
  return { success: true, message: 'Camp card deleted.' };
}

// ── Tab 3: Cadet Reviews (Max 20 Featured) ──────────────────────────────────
async function listReviews(statusFilter = 'all') {
  const query = {};
  if (statusFilter && statusFilter !== 'all') {
    query.status = statusFilter;
  }
  const [reviews, featuredCount] = await Promise.all([
    GalleryReview.find(query).sort({ status: 1, updatedAt: -1 }).lean(),
    GalleryReview.countDocuments({ status: 'featured' }),
  ]);

  return {
    reviews,
    featuredCount,
    maxFeatured: MAX_FEATURED_REVIEWS,
  };
}

async function createReview(payload) {
  const status = ['featured', 'pending', 'hidden'].includes(payload.status)
    ? payload.status
    : 'pending';

  if (status === 'featured') {
    const count = await GalleryReview.countDocuments({ status: 'featured' });
    if (count >= MAX_FEATURED_REVIEWS) {
      const err = new Error(`Maximum ${MAX_FEATURED_REVIEWS} featured reviews reached. Unfeature one first.`);
      err.statusCode = 400;
      throw err;
    }
  }

  const comment = String(payload.comment || '').trim();
  if (!comment || comment.length > 250) {
    const err = new Error('Review must be between 1 and 250 characters.');
    err.statusCode = 400;
    throw err;
  }

  return GalleryReview.create({
    name: String(payload.name || '').trim(),
    rank: String(payload.rank || 'Cadet').trim(),
    unit: String(payload.unit || '3 Assam Bn NCC (SD)').trim(),
    year: String(payload.year || '').trim(),
    camp: String(payload.camp || '').trim(),
    comment,
    status,
  });
}

async function updateReviewStatus(id, status) {
  if (!['featured', 'pending', 'hidden'].includes(status)) {
    const err = new Error('Invalid review status.');
    err.statusCode = 400;
    throw err;
  }

  const review = await GalleryReview.findById(id);
  if (!review) {
    const err = new Error('Review not found.');
    err.statusCode = 404;
    throw err;
  }

  if (status === 'featured' && review.status !== 'featured') {
    const featuredCount = await GalleryReview.countDocuments({ status: 'featured' });
    if (featuredCount >= MAX_FEATURED_REVIEWS) {
      const err = new Error(
        `Maximum ${MAX_FEATURED_REVIEWS} featured reviews allowed on the Landing Page. Unfeature one first.`
      );
      err.statusCode = 400;
      throw err;
    }
  }

  review.status = status;
  await review.save();
  return review;
}

async function deleteReview(id) {
  const review = await GalleryReview.findByIdAndDelete(id);
  if (!review) {
    const err = new Error('Review not found.');
    err.statusCode = 404;
    throw err;
  }
  return { success: true, message: 'Review removed.' };
}

async function getMyCadetReview(cadetId) {
  if (!cadetId) return null;
  return GalleryReview.findOne({ submittedByCadetId: cadetId }).lean();
}

async function submitCadetReview(user, { comment = '', achievement = '' }) {
  const cleanComment = String(comment || '').trim();
  if (!cleanComment || cleanComment.length > 250) {
    const err = new Error('Review must be between 1 and 250 characters.');
    err.statusCode = 400;
    throw err;
  }
  const cleanAchievement = String(achievement || '').trim().slice(0, 120);

  const unitLabel =
    user?.unit === '62AB'
      ? '62 Assam Girls Bn NCC (SW)'
      : `3 Assam Bn NCC (${user?.gender || 'SD'})`;

  const existing = await GalleryReview.findOne({ submittedByCadetId: user._id });
  if (existing) {
    existing.name = user.name || existing.name;
    existing.rank = user.rank || 'Cadet';
    existing.unit = unitLabel;
    existing.year = user.year ? String(user.year) : '';
    existing.achievement = cleanAchievement;
    existing.comment = cleanComment;
    if (existing.status === 'hidden') existing.status = 'pending';
    await existing.save();
    return existing;
  }

  return GalleryReview.create({
    name: user.name || 'Cadet',
    rank: user.rank || 'Cadet',
    unit: unitLabel,
    year: user.year ? String(user.year) : '',
    achievement: cleanAchievement,
    submittedByCadetId: user._id,
    comment: cleanComment,
    status: 'pending',
  });
}

module.exports = {
  MAX_FEATURED_REVIEWS,
  getPublicShowcase,
  createGalleryUploadUrl,
  // Glimpses
  listGlimpses,
  createGlimpse,
  updateGlimpse,
  reorderGlimpse,
  deleteGlimpse,
  // Camps
  listCamps,
  createCamp,
  updateCamp,
  deleteCamp,
  // Reviews
  listReviews,
  createReview,
  getMyCadetReview,
  submitCadetReview,
  updateReviewStatus,
  deleteReview,
};
