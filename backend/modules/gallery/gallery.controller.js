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
};
