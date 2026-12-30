const crypto = require('crypto');
const {
  GalleryGlimpse,
  GalleryCamp,
  GalleryReview,
  TrainingVideo,
  DressGuideItem,
  RefreshmentItem,
  ForceGuideAsset,
  ForceGuideLeadership,
  TRAINING_VIDEO_CATEGORIES,
  DRESS_GUIDE_WINGS,
  DRESS_GUIDE_TYPES,
  REFRESHMENT_SLOTS,
  FORCE_GUIDE_SLOTS,
} = require('./gallery.model');
const { getPresignedUploadUrl, getPublicUrl, deleteFile } = require('../../shared/storage');

const MAX_FEATURED_REVIEWS = 20;
const MAX_VIDEOS_PER_CATEGORY = 8;

function extractYouTubeId(input = '') {
  const raw = String(input || '').trim();
  if (!raw) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw;

  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0];
      return seg && /^[a-zA-Z0-9_-]{11}$/.test(seg) ? seg : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;

      const parts = parsed.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) => ['embed', 'shorts', 'live', 'v'].includes(p));
      if (markerIdx !== -1 && parts[markerIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[markerIdx + 1])) {
        return parts[markerIdx + 1];
      }
    }
  } catch {
    return null;
  }

  return null;
}

function extFromMime(mimeType = 'image/jpeg', fileName = '') {
  const mime = String(mimeType).toLowerCase();
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  const match = String(fileName).toLowerCase().match(/\.(jpe?g|png|webp|pdf)$/);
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

async function isR2KeyReferenced(r2Key, { excludeGlimpseId = null, excludeCampId = null } = {}) {
  if (!r2Key) return false;
  const glimpseQuery = { r2Key };
  if (excludeGlimpseId) glimpseQuery._id = { $ne: excludeGlimpseId };

  const campQuery = { $or: [{ coverR2Key: r2Key }, { 'gallery.r2Key': r2Key }] };
  if (excludeCampId) campQuery._id = { $ne: excludeCampId };

  const [inGlimpses, inCamps] = await Promise.all([
    GalleryGlimpse.exists(glimpseQuery),
    GalleryCamp.exists(campQuery),
  ]);
  return Boolean(inGlimpses || inCamps);
}

// ── Public Showcase (Landing Page — No Auth Required) ───────────────────────
async function getPublicShowcase() {
  const [glimpses, camps, reviews, refreshmentItems] = await Promise.all([
    GalleryGlimpse.find({ isVisible: true }).sort({ order: 1, createdAt: 1 }).lean(),
    GalleryCamp.find({ isVisible: true }).sort({ order: 1, createdAt: 1 }).lean(),
    GalleryReview.find({ status: 'featured' })
      .sort({ order: 1, updatedAt: -1 })
      .limit(MAX_FEATURED_REVIEWS)
      .lean(),
    RefreshmentItem.find().lean(),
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
      desc: c.desc,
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
    refreshment: refreshmentItems.map((r) => ({
      slotKey: r.slotKey,
      fileUrl: r.fileUrl,
    })),
  };
}

// ── Presigned R2 Upload URL for Gallery Images (and Force Guide PDFs) ───────
async function createGalleryUploadUrl({ folder = 'glimpses', campSlug = 'camp', mimeType = 'image/jpeg', fileName = '' }) {
  const normMime = String(mimeType).toLowerCase();
  const allowedMimes =
    folder === 'force_guide'
      ? ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf']
      : ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (!allowedMimes.includes(normMime)) {
    const err = new Error(
      folder === 'force_guide'
        ? 'Only JPG, PNG, WebP images or PDF files are allowed.'
        : 'Only JPG, PNG, or WebP images are allowed.'
    );
    err.statusCode = 400;
    throw err;
  }

  const ext = extFromMime(normMime, fileName);
  const id = crypto.randomUUID();
  const safeSlug = String(campSlug || 'camp').toLowerCase().replace(/[^a-z0-9-_]/g, '') || 'camp';
  const r2Key =
    folder === 'camps'
      ? `site-assets/camps/${safeSlug}/${id}.${ext}`
      : folder === 'dress'
      ? `site-assets/dress/${safeSlug}-${id}.${ext}`
      : folder === 'refreshment'
      ? `site-assets/refreshment/${safeSlug}-${id}.${ext}`
      : folder === 'force_guide'
      ? `site-assets/force-guide/${safeSlug}-${id}.${ext}`
      : `site-assets/glimpses/${id}.${ext}`;

  return getPresignedUploadUrl(r2Key, normMime, 120);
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

  // Replace image in R2 — update DB first, then delete old file only if unreferenced elsewhere
  let oldR2KeyToDelete = null;
  if (payload.r2Key && payload.r2Key !== item.r2Key) {
    oldR2KeyToDelete = item.r2Key;
    item.r2Key = payload.r2Key;
    item.fileUrl = payload.fileUrl || getPublicUrl(payload.r2Key);
  }

  await item.save();
  if (oldR2KeyToDelete && !(await isR2KeyReferenced(oldR2KeyToDelete))) {
    await safeDeleteR2(oldR2KeyToDelete);
  }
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

  const oldKey = item.r2Key;
  await GalleryGlimpse.findByIdAndDelete(id);
  if (oldKey && !(await isR2KeyReferenced(oldKey))) {
    await safeDeleteR2(oldKey);
  }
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
    desc: String(payload.desc || '').trim(),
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

  ['title', 'subtitle', 'desc'].forEach((field) => {
    if (payload[field] !== undefined) camp[field] = String(payload[field]).trim();
  });

  if (payload.isVisible !== undefined) camp.isVisible = Boolean(payload.isVisible);
  if (payload.socialLinks) {
    camp.socialLinks = {
      instagram: String(payload.socialLinks.instagram || '').trim(),
      twitter: String(payload.socialLinks.twitter || '').trim(),
    };
  }

  const keysPendingDelete = new Set();

  if (payload.coverR2Key && payload.coverR2Key !== camp.coverR2Key) {
    const oldCoverKey = camp.coverR2Key;
    const oldCoverUrl = camp.coverUrl;
    const nextCoverUrl = payload.coverUrl || getPublicUrl(payload.coverR2Key);

    camp.coverR2Key = payload.coverR2Key;
    camp.coverUrl = nextCoverUrl;

    // Keep popup gallery synced when the old cover photo is also listed inside gallery[]
    let galleryTouched = false;
    for (const g of camp.gallery || []) {
      if ((oldCoverKey && g.r2Key === oldCoverKey) || (oldCoverUrl && g.fileUrl === oldCoverUrl)) {
        g.r2Key = payload.coverR2Key;
        g.fileUrl = nextCoverUrl;
        galleryTouched = true;
      }
    }
    if (galleryTouched) {
      camp.markModified('gallery');
    }

    if (oldCoverKey) {
      keysPendingDelete.add(oldCoverKey);
    }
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
      camp.gallery = camp.gallery.filter((g) => g !== match);
      if (match.r2Key) {
        keysPendingDelete.add(match.r2Key);
      }
    }
  }

  await camp.save();
  for (const key of keysPendingDelete) {
    if (!(await isR2KeyReferenced(key))) {
      await safeDeleteR2(key);
    }
  }
  return camp;
}

async function deleteCamp(id) {
  const camp = await GalleryCamp.findById(id);
  if (!camp) {
    const err = new Error('Camp card not found.');
    err.statusCode = 404;
    throw err;
  }

  const keysToCheck = new Set();
  if (camp.coverR2Key) keysToCheck.add(camp.coverR2Key);
  for (const g of camp.gallery || []) {
    if (g.r2Key) keysToCheck.add(g.r2Key);
  }

  await GalleryCamp.findByIdAndDelete(id);
  for (const key of keysToCheck) {
    if (!(await isR2KeyReferenced(key))) {
      await safeDeleteR2(key);
    }
  }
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

// ── Training Videos (Cadet Field Guide, max 3 per category) ────────────────
async function listTrainingVideos(category = 'All') {
  const query = {};
  if (category && category !== 'All') {
    if (!TRAINING_VIDEO_CATEGORIES.includes(category)) {
      const err = new Error('Invalid video category.');
      err.statusCode = 400;
      throw err;
    }
    query.category = category;
  }

  const videos = await TrainingVideo.find(query)
    .sort({ order: 1, createdAt: 1 })
    .lean();

  const catRank = new Map(TRAINING_VIDEO_CATEGORIES.map((c, idx) => [c, idx]));
  videos.sort((a, b) => {
    const diff = (catRank.get(a.category) ?? 99) - (catRank.get(b.category) ?? 99);
    if (diff !== 0) return diff;
    if ((a.order ?? 0) !== (b.order ?? 0)) return (a.order ?? 0) - (b.order ?? 0);
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  return videos;
}

async function createTrainingVideo(payload = {}, user = null) {
  const category = String(payload.category || '').trim();
  const url = String(payload.url || '').trim();

  if (!TRAINING_VIDEO_CATEGORIES.includes(category)) {
    const err = new Error(`Category must be one of: ${TRAINING_VIDEO_CATEGORIES.join(', ')}.`);
    err.statusCode = 400;
    throw err;
  }

  const videoId = extractYouTubeId(url);
  if (!videoId) {
    const err = new Error('Please paste a valid YouTube video URL (watch, youtu.be, shorts, or embed).');
    err.statusCode = 400;
    throw err;
  }

  const existingCount = await TrainingVideo.countDocuments({ category });
  if (existingCount >= MAX_VIDEOS_PER_CATEGORY) {
    const err = new Error(`${category} already has ${MAX_VIDEOS_PER_CATEGORY} videos (maximum limit). Replace or delete one first.`);
    err.statusCode = 400;
    throw err;
  }

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  return TrainingVideo.create({
    category,
    url: canonicalUrl,
    videoId,
    order: existingCount,
    addedBy: user?._id || null,
  });
}

async function updateTrainingVideo(id, payload = {}) {
  const doc = await TrainingVideo.findById(id);
  if (!doc) {
    const err = new Error('Training video not found.');
    err.statusCode = 404;
    throw err;
  }

  if (payload.category !== undefined) {
    const nextCat = String(payload.category || '').trim();
    if (!TRAINING_VIDEO_CATEGORIES.includes(nextCat)) {
      const err = new Error(`Category must be one of: ${TRAINING_VIDEO_CATEGORIES.join(', ')}.`);
      err.statusCode = 400;
      throw err;
    }
    if (nextCat !== doc.category) {
      const count = await TrainingVideo.countDocuments({ category: nextCat });
      if (count >= MAX_VIDEOS_PER_CATEGORY) {
        const err = new Error(`${nextCat} already has ${MAX_VIDEOS_PER_CATEGORY} videos (maximum limit).`);
        err.statusCode = 400;
        throw err;
      }
      doc.category = nextCat;
    }
  }

  if (payload.url !== undefined) {
    const videoId = extractYouTubeId(payload.url);
    if (!videoId) {
      const err = new Error('Please paste a valid YouTube video URL.');
      err.statusCode = 400;
      throw err;
    }
    doc.videoId = videoId;
    doc.url = `https://www.youtube.com/watch?v=${videoId}`;
  }

  await doc.save();
  return doc;
}

async function deleteTrainingVideo(id) {
  const deleted = await TrainingVideo.findByIdAndDelete(id);
  if (!deleted) {
    const err = new Error('Training video not found.');
    err.statusCode = 404;
    throw err;
  }
  return { success: true, message: 'Training video removed.' };
}

// ── Tab 5: Dress Guide (6 Fixed Slots: SD/SW x Tracksuit/Khaki/Ceremonial) ──
async function listDressGuide({ wing } = {}) {
  const query = {};
  if (wing && DRESS_GUIDE_WINGS.includes(String(wing).toUpperCase())) {
    query.wing = String(wing).toUpperCase();
  }
  return DressGuideItem.find(query).sort({ wing: 1, dressType: 1 }).lean();
}

async function upsertDressGuideItem({ wing, dressType, r2Key, fileUrl }, user) {
  const normWing = String(wing || '').trim().toUpperCase();
  const normType = String(dressType || '').trim().toLowerCase();

  if (!DRESS_GUIDE_WINGS.includes(normWing)) {
    const err = new Error('Wing must be SD or SW.');
    err.statusCode = 400;
    throw err;
  }
  if (!DRESS_GUIDE_TYPES.includes(normType)) {
    const err = new Error(`Dress type must be one of: ${DRESS_GUIDE_TYPES.join(', ')}.`);
    err.statusCode = 400;
    throw err;
  }
  if (!r2Key || !fileUrl) {
    const err = new Error('Uploaded image key and URL are required.');
    err.statusCode = 400;
    throw err;
  }

  const existing = await DressGuideItem.findOne({ wing: normWing, dressType: normType });
  if (existing && existing.r2Key && existing.r2Key !== r2Key) {
    await safeDeleteR2(existing.r2Key);
  }

  const saved = await DressGuideItem.findOneAndUpdate(
    { wing: normWing, dressType: normType },
    {
      $set: {
        wing: normWing,
        dressType: normType,
        r2Key: String(r2Key).trim(),
        fileUrl: String(fileUrl).trim(),
        updatedBy: user?._id || null,
      },
    },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  return saved;
}

async function deleteDressGuideItem({ wing, dressType }) {
  const normWing = String(wing || '').trim().toUpperCase();
  const normType = String(dressType || '').trim().toLowerCase();

  const deleted = await DressGuideItem.findOneAndDelete({ wing: normWing, dressType: normType });
  if (!deleted) {
    const err = new Error('Dress guide image not found.');
    err.statusCode = 404;
    throw err;
  }
  await safeDeleteR2(deleted.r2Key);
  return { success: true, message: 'Dress guide image removed.' };
}

// ── Tab 6: Refreshment Showcase (3 Fixed Slots on Landing Page) ──────────────
async function listRefreshmentItems() {
  return RefreshmentItem.find().sort({ slotKey: 1 }).lean();
}

async function upsertRefreshmentItem({ slotKey, r2Key, fileUrl }, user) {
  const normSlot = String(slotKey || '').trim().toLowerCase();
  if (!REFRESHMENT_SLOTS.includes(normSlot)) {
    const err = new Error(`Refreshment slot must be one of: ${REFRESHMENT_SLOTS.join(', ')}.`);
    err.statusCode = 400;
    throw err;
  }
  if (!r2Key || !fileUrl) {
    const err = new Error('Uploaded image key and URL are required.');
    err.statusCode = 400;
    throw err;
  }

  const existing = await RefreshmentItem.findOne({ slotKey: normSlot });
  if (existing && existing.r2Key && existing.r2Key !== r2Key) {
    await safeDeleteR2(existing.r2Key);
  }

  return RefreshmentItem.findOneAndUpdate(
    { slotKey: normSlot },
    {
      $set: {
        slotKey: normSlot,
        r2Key: String(r2Key).trim(),
        fileUrl: String(fileUrl).trim(),
        updatedBy: user?._id || null,
      },
    },
    { upsert: true, new: true, runValidators: true }
  ).lean();
}

async function deleteRefreshmentItem(slotKey) {
  const normSlot = String(slotKey || '').trim().toLowerCase();
  const deleted = await RefreshmentItem.findOneAndDelete({ slotKey: normSlot });
  if (!deleted) {
    const err = new Error('Refreshment image not found.');
    err.statusCode = 404;
    throw err;
  }
  await safeDeleteR2(deleted.r2Key);
  return { success: true, message: 'Refreshment image removed.' };
}

// ── Force Guide (4 Poster/PDF Slots + Shared & Unit HQ Leadership) ──────────
function normalizeForceGuideLeadership(doc) {
  const s = doc?.shared || {};
  const u3 = doc?.units?.['3AB'] || {};
  const u62 = doc?.units?.['62AB'] || {};
  return {
    shared: {
      defenceMinister: s.defenceMinister || '',
      cds: s.cds || '',
      coas: s.coas || '',
      dgNcc: s.dgNcc || '',
      adgNer: s.adgNer || '',
      groupCommander: s.groupCommander || '',
    },
    units: {
      '3AB': {
        co: u3.co || '',
        ao: u3.ao || '',
        sm: u3.sm || '',
        trgJco: u3.trgJco || '',
        trgGci: u3.trgGci || '',
      },
      '62AB': {
        co: u62.co || '',
        ao: u62.ao || '',
        sm: u62.sm || '',
        trgGci: u62.trgGci || '',
      },
    },
    updatedAt: doc?.updatedAt || null,
  };
}

async function getForceGuide({ unit = null } = {}) {
  const [assets, leadershipDoc] = await Promise.all([
    ForceGuideAsset.find().sort({ slotKey: 1 }).lean(),
    ForceGuideLeadership.findOne({ docKey: 'default' }).lean(),
  ]);
  const full = normalizeForceGuideLeadership(leadershipDoc);
  if (unit === '3AB' || unit === '62AB') {
    return {
      assets,
      leadership: {
        shared: full.shared,
        unit: full.units[unit],
        unitCode: unit,
        updatedAt: full.updatedAt,
      },
    };
  }
  return { assets, leadership: full };
}

async function upsertForceGuideAsset({ slotKey, r2Key, fileUrl, fileType, fileName }, user) {
  const normSlot = String(slotKey || '').trim().toLowerCase();
  if (!FORCE_GUIDE_SLOTS.includes(normSlot)) {
    const err = new Error(`Force Guide slot must be one of: ${FORCE_GUIDE_SLOTS.join(', ')}.`);
    err.statusCode = 400;
    throw err;
  }
  if (!r2Key || !fileUrl) {
    const err = new Error('Uploaded file key and URL are required.');
    err.statusCode = 400;
    throw err;
  }

  const normType =
    fileType === 'pdf' || String(r2Key).toLowerCase().endsWith('.pdf') ? 'pdf' : 'image';

  const existing = await ForceGuideAsset.findOne({ slotKey: normSlot }).lean();
  const oldR2Key = existing?.r2Key && existing.r2Key !== r2Key ? existing.r2Key : null;

  const updated = await ForceGuideAsset.findOneAndUpdate(
    { slotKey: normSlot },
    {
      $set: {
        slotKey: normSlot,
        r2Key: String(r2Key).trim(),
        fileUrl: String(fileUrl).trim(),
        fileType: normType,
        fileName: String(fileName || '').trim().slice(0, 200),
        updatedBy: user?._id || null,
      },
    },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  // Delete old R2 object only after MongoDB confirms the replacement
  if (oldR2Key) {
    await safeDeleteR2(oldR2Key);
  }

  return updated;
}

async function deleteForceGuideAsset(slotKey) {
  const normSlot = String(slotKey || '').trim().toLowerCase();
  const deleted = await ForceGuideAsset.findOneAndDelete({ slotKey: normSlot });
  if (!deleted) {
    const err = new Error('Force Guide file not found.');
    err.statusCode = 404;
    throw err;
  }
  await safeDeleteR2(deleted.r2Key);
  return { success: true, message: 'Force Guide file removed.' };
}

async function updateForceGuideLeadership(payload = {}, user) {
  const cleanStr = (v) => String(v ?? '').trim().slice(0, 120);
  const existing = await ForceGuideLeadership.findOne({ docKey: 'default' }).lean();
  const current = normalizeForceGuideLeadership(existing);

  const nextShared = { ...current.shared };
  if (payload.shared && typeof payload.shared === 'object') {
    for (const k of ['defenceMinister', 'cds', 'coas', 'dgNcc', 'adgNer', 'groupCommander']) {
      if (payload.shared[k] !== undefined) nextShared[k] = cleanStr(payload.shared[k]);
    }
  }

  const isLead = user?.roles?.includes('lead_admin');
  const callerUnit = user?.unit === '62AB' ? '62AB' : '3AB';

  const next3AB = { ...current.units['3AB'] };
  if ((isLead || callerUnit === '3AB') && payload.units?.['3AB'] && typeof payload.units['3AB'] === 'object') {
    for (const k of ['co', 'ao', 'sm', 'trgJco', 'trgGci']) {
      if (payload.units['3AB'][k] !== undefined) next3AB[k] = cleanStr(payload.units['3AB'][k]);
    }
  }

  const next62AB = { ...current.units['62AB'] };
  if ((isLead || callerUnit === '62AB') && payload.units?.['62AB'] && typeof payload.units['62AB'] === 'object') {
    for (const k of ['co', 'ao', 'sm', 'trgGci']) {
      if (payload.units['62AB'][k] !== undefined) next62AB[k] = cleanStr(payload.units['62AB'][k]);
    }
  }

  const saved = await ForceGuideLeadership.findOneAndUpdate(
    { docKey: 'default' },
    {
      $set: {
        docKey: 'default',
        shared: nextShared,
        units: { '3AB': next3AB, '62AB': next62AB },
        updatedBy: user?._id || null,
      },
    },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  return normalizeForceGuideLeadership(saved);
}

module.exports = {
  MAX_FEATURED_REVIEWS,
  MAX_VIDEOS_PER_CATEGORY,
  TRAINING_VIDEO_CATEGORIES,
  DRESS_GUIDE_WINGS,
  DRESS_GUIDE_TYPES,
  REFRESHMENT_SLOTS,
  FORCE_GUIDE_SLOTS,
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
  // Training Videos
  listTrainingVideos,
  createTrainingVideo,
  updateTrainingVideo,
  deleteTrainingVideo,
  // Dress Guide
  listDressGuide,
  upsertDressGuideItem,
  deleteDressGuideItem,
  // Refreshment Showcase
  listRefreshmentItems,
  upsertRefreshmentItem,
  deleteRefreshmentItem,
  // Force Guide
  getForceGuide,
  upsertForceGuideAsset,
  deleteForceGuideAsset,
  updateForceGuideLeadership,
};
