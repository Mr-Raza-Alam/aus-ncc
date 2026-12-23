import api from '../../../shared/api/axios';

const galleryApi = {
  getPublicShowcase: async () => {
    const res = await api.get('/api/gallery/public');
    return res.data?.data || { glimpses: [], camps: [], reviews: [] };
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
};

export default galleryApi;
