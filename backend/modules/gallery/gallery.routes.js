const express = require('express');
const router = express.Router();
const galleryController = require('./gallery.controller');
const { authenticate, requireSUOOrAbove } = require('../../shared/rbac');

// Public Landing Page Showcase (no auth required)
router.get('/public', galleryController.getPublicShowcase);

// Presigned Cloudflare R2 Upload URL for Gallery Images
router.post('/upload-url', authenticate, requireSUOOrAbove, galleryController.getUploadUrl);

// Tab 1: Glimpses
router.get('/glimpses', authenticate, requireSUOOrAbove, galleryController.listGlimpses);
router.post('/glimpses', authenticate, requireSUOOrAbove, galleryController.createGlimpse);
router.patch('/glimpses/:id', authenticate, requireSUOOrAbove, galleryController.updateGlimpse);
router.patch('/glimpses/:id/reorder', authenticate, requireSUOOrAbove, galleryController.reorderGlimpse);
router.delete('/glimpses/:id', authenticate, requireSUOOrAbove, galleryController.deleteGlimpse);

// Tab 2: Camps & Adventure
router.get('/camps', authenticate, requireSUOOrAbove, galleryController.listCamps);
router.post('/camps', authenticate, requireSUOOrAbove, galleryController.createCamp);
router.patch('/camps/:id', authenticate, requireSUOOrAbove, galleryController.updateCamp);
router.delete('/camps/:id', authenticate, requireSUOOrAbove, galleryController.deleteCamp);

// Cadet Review Submission (Authenticated Cadet)
router.get('/cadet/review', authenticate, galleryController.getMyCadetReview);
router.post('/cadet/review', authenticate, galleryController.submitCadetReview);

// Tab 3: Cadet Reviews (max 20 featured)
router.get('/reviews', authenticate, requireSUOOrAbove, galleryController.listReviews);
router.post('/reviews', authenticate, requireSUOOrAbove, galleryController.createReview);
router.patch('/reviews/:id/status', authenticate, requireSUOOrAbove, galleryController.updateReviewStatus);
router.delete('/reviews/:id', authenticate, requireSUOOrAbove, galleryController.deleteReview);

module.exports = router;
