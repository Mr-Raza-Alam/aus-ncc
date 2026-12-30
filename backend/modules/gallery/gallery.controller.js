const galleryService = require('./gallery.service');

async function getPublicShowcase(_req, res, next) {
  try {
    const data = await galleryService.getPublicShowcase();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function getUploadUrl(req, res, next) {
  try {
    const data = await galleryService.createGalleryUploadUrl(req.body);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

// ── Glimpses ────────────────────────────────────────────────────────────────
async function listGlimpses(_req, res, next) {
  try {
    const data = await galleryService.listGlimpses();
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

async function createGlimpse(req, res, next) {
  try {
    const data = await galleryService.createGlimpse(req.body, req.user);
    res.status(201).json({ success: true, message: 'Photo added to Glimpses.', data });
  } catch (err) {
    next(err);
  }
}

async function updateGlimpse(req, res, next) {
  try {
    const data = await galleryService.updateGlimpse(req.params.id, req.body);
    res.json({ success: true, message: 'Glimpse updated.', data });
  } catch (err) {
    next(err);
  }
}

async function reorderGlimpse(req, res, next) {
  try {
    const data = await galleryService.reorderGlimpse(req.params.id, req.body.direction);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function deleteGlimpse(req, res, next) {
  try {
    const result = await galleryService.deleteGlimpse(req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ── Camps ───────────────────────────────────────────────────────────────────
async function listCamps(_req, res, next) {
  try {
    const data = await galleryService.listCamps();
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    next(err);
  }
}

async function createCamp(req, res, next) {
  try {
    const data = await galleryService.createCamp(req.body);
    res.status(201).json({ success: true, message: 'Camp card created.', data });
  } catch (err) {
    next(err);
  }
}

async function updateCamp(req, res, next) {
  try {
    const data = await galleryService.updateCamp(req.params.id, req.body);
    res.json({ success: true, message: 'Camp card updated.', data });
  } catch (err) {
    next(err);
  }
}

async function deleteCamp(req, res, next) {
  try {
    const result = await galleryService.deleteCamp(req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ── Reviews ─────────────────────────────────────────────────────────────────
async function listReviews(req, res, next) {
  try {
    const data = await galleryService.listReviews(req.query.status || 'all');
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

async function createReview(req, res, next) {
  try {
    const data = await galleryService.createReview(req.body);
    res.status(201).json({ success: true, message: 'Review added.', data });
  } catch (err) {
    next(err);
  }
}

async function updateReviewStatus(req, res, next) {
  try {
    const data = await galleryService.updateReviewStatus(req.params.id, req.body.status);
    res.json({ success: true, message: `Review marked as ${data.status}.`, data });
  } catch (err) {
    next(err);
  }
}

async function getMyCadetReview(req, res, next) {
  try {
    const data = await galleryService.getMyCadetReview(req.user?._id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function submitCadetReview(req, res, next) {
  try {
    const data = await galleryService.submitCadetReview(req.user, req.body || {});
    res.status(201).json({
      success: true,
      message: 'Your NCC review has been submitted for Admin review.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function deleteReview(req, res, next) {
  try {
    const result = await galleryService.deleteReview(req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ── Training Videos ─────────────────────────────────────────────────────────
async function listTrainingVideos(req, res, next) {
  try {
    const data = await galleryService.listTrainingVideos(req.query.category || 'All');
    res.json({
      success: true,
      data,
      count: data.length,
      categories: galleryService.TRAINING_VIDEO_CATEGORIES,
      maxPerCategory: galleryService.MAX_VIDEOS_PER_CATEGORY,
    });
  } catch (err) {
    next(err);
  }
}

async function createTrainingVideo(req, res, next) {
  try {
    const data = await galleryService.createTrainingVideo(req.body, req.user);
    res.status(201).json({ success: true, message: 'Training video added.', data });
  } catch (err) {
    next(err);
  }
}

async function updateTrainingVideo(req, res, next) {
  try {
    const data = await galleryService.updateTrainingVideo(req.params.id, req.body);
    res.json({ success: true, message: 'Training video updated.', data });
  } catch (err) {
    next(err);
  }
}

async function deleteTrainingVideo(req, res, next) {
  try {
    const result = await galleryService.deleteTrainingVideo(req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function listDressGuide(req, res, next) {
  try {
    const isAdmin = req.userType === 'admin' || req.user?.roles?.some((r) => ['lead_admin', 'cto', 'suo', 'assistant'].includes(r));
    const wing = isAdmin
      ? req.query.wing
      : req.user?.gender === 'SW' || req.user?.unit === '62AB'
      ? 'SW'
      : 'SD';
    const data = await galleryService.listDressGuide({ wing });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function saveDressGuideItem(req, res, next) {
  try {
    const data = await galleryService.upsertDressGuideItem(
      {
        wing: req.params.wing,
        dressType: req.params.dressType,
        r2Key: req.body?.r2Key,
        fileUrl: req.body?.fileUrl,
      },
      req.user
    );
    res.json({ success: true, message: 'Dress guide image saved.', data });
  } catch (err) {
    next(err);
  }
}

async function deleteDressGuideItem(req, res, next) {
  try {
    const result = await galleryService.deleteDressGuideItem({
      wing: req.params.wing,
      dressType: req.params.dressType,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ── Refreshment Showcase (3 Fixed Landing Page Slots) ───────────────────────
async function listRefreshment(_req, res, next) {
  try {
    const data = await galleryService.listRefreshmentItems();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function saveRefreshmentItem(req, res, next) {
  try {
    const data = await galleryService.upsertRefreshmentItem(
      {
        slotKey: req.params.slotKey,
        r2Key: req.body?.r2Key,
        fileUrl: req.body?.fileUrl,
      },
      req.user
    );
    res.json({ success: true, message: 'Refreshment photo saved.', data });
  } catch (err) {
    next(err);
  }
}

async function deleteRefreshmentItem(req, res, next) {
  try {
    const result = await galleryService.deleteRefreshmentItem(req.params.slotKey);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// ── Force Guide (NCC & Army Structure, Ranks & Leadership) ──────────────────
async function getForceGuide(req, res, next) {
  try {
    const isAdmin =
      req.userType === 'admin' ||
      req.user?.roles?.some((r) => ['lead_admin', 'cto', 'suo', 'assistant'].includes(r));
    const unit = isAdmin ? null : req.user?.unit === '62AB' ? '62AB' : '3AB';
    const data = await galleryService.getForceGuide({ unit });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function saveForceGuideAsset(req, res, next) {
  try {
    const data = await galleryService.upsertForceGuideAsset(
      {
        slotKey: req.params.slotKey,
        r2Key: req.body?.r2Key,
        fileUrl: req.body?.fileUrl,
        fileType: req.body?.fileType,
        fileName: req.body?.fileName,
      },
      req.user
    );
    res.json({ success: true, message: 'Force Guide file saved.', data });
  } catch (err) {
    next(err);
  }
}

async function deleteForceGuideAsset(req, res, next) {
  try {
    const result = await galleryService.deleteForceGuideAsset(req.params.slotKey);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function saveForceGuideLeadership(req, res, next) {
  try {
    const data = await galleryService.updateForceGuideLeadership(req.body || {}, req.user);
    res.json({ success: true, message: 'Leadership details saved.', data });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getPublicShowcase,
  getUploadUrl,
  listGlimpses,
  createGlimpse,
  updateGlimpse,
  reorderGlimpse,
  deleteGlimpse,
  listCamps,
  createCamp,
  updateCamp,
  deleteCamp,
  listReviews,
  createReview,
  getMyCadetReview,
  submitCadetReview,
  updateReviewStatus,
  deleteReview,
  listTrainingVideos,
  createTrainingVideo,
  updateTrainingVideo,
  deleteTrainingVideo,
  listDressGuide,
  saveDressGuideItem,
  deleteDressGuideItem,
  listRefreshment,
  saveRefreshmentItem,
  deleteRefreshmentItem,
  getForceGuide,
  saveForceGuideAsset,
  deleteForceGuideAsset,
  saveForceGuideLeadership,
};
