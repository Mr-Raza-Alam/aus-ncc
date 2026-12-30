import api from '../../../shared/api/axios';

const galleryApi = {
  getPublicShowcase: async () => {
    const res = await api.get('/api/gallery/public');
    return res.data?.data || { glimpses: [], camps: [], reviews: [], refreshment: [] };
  },

  getUploadUrl: async (payload) => {
    const res = await api.post('/api/gallery/upload-url', payload);
    return res.data?.data || res.data;
  },

  uploadToPresignedUrl: async (uploadUrl, file, contentType = 'image/jpeg') => {
    const response = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: file,
    });
    if (!response.ok) {
      throw new Error(`Cloudflare R2 upload failed (${response.status}).`);
    }
  },

  // Tab 1: Glimpses
  listGlimpses: async () => {
    const res = await api.get('/api/gallery/glimpses');
    return res.data?.data || [];
  },
  createGlimpse: async (payload) => {
    const res = await api.post('/api/gallery/glimpses', payload);
    return res.data;
  },
  updateGlimpse: async (id, payload) => {
    const res = await api.patch(`/api/gallery/glimpses/${id}`, payload);
    return res.data;
  },
  reorderGlimpse: async (id, direction) => {
    const res = await api.patch(`/api/gallery/glimpses/${id}/reorder`, { direction });
    return res.data?.data || [];
  },
  deleteGlimpse: async (id) => {
    const res = await api.delete(`/api/gallery/glimpses/${id}`);
    return res.data;
  },

  // Tab 2: Camps
  listCamps: async () => {
    const res = await api.get('/api/gallery/camps');
    return res.data?.data || [];
  },
  createCamp: async (payload) => {
    const res = await api.post('/api/gallery/camps', payload);
    return res.data;
  },
  updateCamp: async (id, payload) => {
    const res = await api.patch(`/api/gallery/camps/${id}`, payload);
    return res.data;
  },
  deleteCamp: async (id) => {
    const res = await api.delete(`/api/gallery/camps/${id}`);
    return res.data;
  },

  // Tab 3: Reviews
  listReviews: async (status = 'all') => {
    const res = await api.get('/api/gallery/reviews', { params: { status } });
    return res.data;
  },
  createReview: async (payload) => {
    const res = await api.post('/api/gallery/reviews', payload);
    return res.data;
  },
  updateReviewStatus: async (id, status) => {
    const res = await api.patch(`/api/gallery/reviews/${id}/status`, { status });
    return res.data;
  },
  deleteReview: async (id) => {
    const res = await api.delete(`/api/gallery/reviews/${id}`);
    return res.data;
  },

  // Cadet Review Submission
  getMyCadetReview: async () => {
    const res = await api.get('/api/gallery/cadet/review');
    return res.data?.data || null;
  },
  submitCadetReview: async (payload) => {
    const res = await api.post('/api/gallery/cadet/review', payload);
    return res.data;
  },

  // Tab 4: Training Videos (Cadet Field Guide, max 3 per category)
  listTrainingVideos: async (category = 'All') => {
    const res = await api.get('/api/gallery/videos', {
      params: category && category !== 'All' ? { category } : undefined,
    });
    return res.data?.data || [];
  },
  createTrainingVideo: async (payload) => {
    const res = await api.post('/api/gallery/videos', payload);
    return res.data;
  },
  updateTrainingVideo: async (id, payload) => {
    const res = await api.patch(`/api/gallery/videos/${id}`, payload);
    return res.data;
  },
  deleteTrainingVideo: async (id) => {
    const res = await api.delete(`/api/gallery/videos/${id}`);
    return res.data;
  },

  // Tab 5: Dress Guide (6 fixed slots: SD/SW x tracksuit/khaki/ceremonial)
  listDressGuide: async (wing) => {
    const res = await api.get('/api/gallery/dress', {
      params: wing ? { wing } : undefined,
    });
    return res.data?.data || [];
  },
  saveDressGuideItem: async (wing, dressType, payload) => {
    const res = await api.put(`/api/gallery/dress/${wing}/${dressType}`, payload);
    return res.data;
  },
  deleteDressGuideItem: async (wing, dressType) => {
    const res = await api.delete(`/api/gallery/dress/${wing}/${dressType}`);
    return res.data;
  },

  // Tab 6: Refreshment Showcase (3 fixed Landing Page slots)
  listRefreshment: async () => {
    const res = await api.get('/api/gallery/refreshment');
    return res.data?.data || [];
  },
  saveRefreshmentItem: async (slotKey, payload) => {
    const res = await api.put(`/api/gallery/refreshment/${slotKey}`, payload);
    return res.data;
  },
  deleteRefreshmentItem: async (slotKey) => {
    const res = await api.delete(`/api/gallery/refreshment/${slotKey}`);
    return res.data;
  },

  // Force Guide (4 poster/PDF slots + Shared & Unit HQ leadership)
  getForceGuide: async () => {
    const res = await api.get('/api/gallery/force-guide');
    return (
      res.data?.data || {
        assets: [],
        leadership: {
          shared: { defenceMinister: '', cds: '', coas: '', dgNcc: '', adgNer: '', groupCommander: '' },
          units: {
            '3AB': { co: '', ao: '', sm: '', trgJco: '', trgGci: '' },
            '62AB': { co: '', ao: '', sm: '', trgGci: '' },
          },
        },
      }
    );
  },
  saveForceGuideAsset: async (slotKey, payload) => {
    const res = await api.put(`/api/gallery/force-guide/assets/${slotKey}`, payload);
    return res.data;
  },
  deleteForceGuideAsset: async (slotKey) => {
    const res = await api.delete(`/api/gallery/force-guide/assets/${slotKey}`);
    return res.data;
  },
  saveForceGuideLeadership: async (payload) => {
    const res = await api.put('/api/gallery/force-guide/leadership', payload);
    return res.data;
  },
};

export default galleryApi;
