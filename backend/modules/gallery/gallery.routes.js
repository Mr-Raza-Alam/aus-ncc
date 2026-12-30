const express = require('express');
const router = express.Router();
const galleryController = require('./gallery.controller');
const { authenticate, requireSUOOrAbove, requireServiceAccess } = require('../../shared/rbac');
const galleryAdmin = [authenticate, requireSUOOrAbove, requireServiceAccess('gallery')];

// Public Landing Page Showcase (no auth required)
router.get('/public', galleryController.getPublicShowcase);

// Presigned Cloudflare R2 Upload URL for Gallery Images
router.post('/upload-url', ...galleryAdmin, galleryController.getUploadUrl);

// Tab 1: Glimpses
router.get('/glimpses', ...galleryAdmin, galleryController.listGlimpses);
router.post('/glimpses', ...galleryAdmin, galleryController.createGlimpse);
router.patch('/glimpses/:id', ...galleryAdmin, galleryController.updateGlimpse);
router.patch('/glimpses/:id/reorder', ...galleryAdmin, galleryController.reorderGlimpse);
router.delete('/glimpses/:id', ...galleryAdmin, galleryController.deleteGlimpse);

// Tab 2: Camps & Adventure
router.get('/camps', ...galleryAdmin, galleryController.listCamps);
router.post('/camps', ...galleryAdmin, galleryController.createCamp);
router.patch('/camps/:id', ...galleryAdmin, galleryController.updateCamp);
router.delete('/camps/:id', ...galleryAdmin, galleryController.deleteCamp);

// Cadet Review Submission (Authenticated Cadet)
router.get('/cadet/review', authenticate, galleryController.getMyCadetReview);
router.post('/cadet/review', authenticate, galleryController.submitCadetReview);

// Tab 3: Cadet Reviews (max 20 featured)
router.get('/reviews', ...galleryAdmin, galleryController.listReviews);
router.post('/reviews', ...galleryAdmin, galleryController.createReview);
router.patch('/reviews/:id/status', ...galleryAdmin, galleryController.updateReviewStatus);
router.delete('/reviews/:id', ...galleryAdmin, galleryController.deleteReview);

// Tab 4: Training Videos (Cadet Field Guide, max 8 per category)
router.get('/videos', authenticate, galleryController.listTrainingVideos);
router.post('/videos', ...galleryAdmin, galleryController.createTrainingVideo);
router.patch('/videos/:id', ...galleryAdmin, galleryController.updateTrainingVideo);
router.delete('/videos/:id', ...galleryAdmin, galleryController.deleteTrainingVideo);

// Tab 5: Dress Guide (6 fixed slots: SD/SW x tracksuit/khaki/ceremonial)
router.get('/dress', authenticate, galleryController.listDressGuide);
router.put('/dress/:wing/:dressType', ...galleryAdmin, galleryController.saveDressGuideItem);
router.delete('/dress/:wing/:dressType', ...galleryAdmin, galleryController.deleteDressGuideItem);

// Tab 6: Refreshment Showcase (3 fixed slots on Landing Page)
router.get('/refreshment', ...galleryAdmin, galleryController.listRefreshment);
router.put('/refreshment/:slotKey', ...galleryAdmin, galleryController.saveRefreshmentItem);
router.delete('/refreshment/:slotKey', ...galleryAdmin, galleryController.deleteRefreshmentItem);

// Force Guide (4 poster/PDF slots + Shared & Unit HQ leadership)
router.get('/force-guide', authenticate, galleryController.getForceGuide);
router.put('/force-guide/assets/:slotKey', ...galleryAdmin, galleryController.saveForceGuideAsset);
router.delete('/force-guide/assets/:slotKey', ...galleryAdmin, galleryController.deleteForceGuideAsset);
router.put('/force-guide/leadership', ...galleryAdmin, galleryController.saveForceGuideLeadership);

module.exports = router;
