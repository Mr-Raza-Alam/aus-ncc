import axios from 'axios';
import { applyAuthHeaders } from '../../../shared/auth/sessionSync';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

// Admin HTTP client (uses officer token)
const adminApi = axios.create({
  baseURL: `${BASE_URL.replace(/\/$/, '')}/learning`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
});

adminApi.interceptors.request.use((config) => applyAuthHeaders(config, { includeActiveUnit: true }));

// Cadet HTTP client (uses cadet token)
const cadetApi = axios.create({
  baseURL: `${BASE_URL.replace(/\/$/, '')}/learning`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
});

cadetApi.interceptors.request.use((config) => applyAuthHeaders(config, { includeActiveUnit: false }));

// ─── Error helper ──────────────────────────────────────────────────
function extractError(err) {
  return err?.response?.data?.message || err?.message || 'An unexpected error occurred.';
}

export const learningApi = {

  // ── Overview & Subjects ────────────────────────────────────────────
  getOverview: async (unit) => {
    try {
      const res = await adminApi.get('/overview', { params: unit ? { unit } : undefined });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getSubjects: async () => {
    try {
      const res = await adminApi.get('/subjects');
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── Syllabus Subjects (19 Pre-Seeded Curriculum Slots + Presigned R2) ──
  getSyllabusSubjects: async (params = {}) => {
    try {
      const res = await adminApi.get('/syllabus-subjects', { params });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getUploadUrl: async (payload) => {
    try {
      const res = await adminApi.post('/upload-url', payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  uploadToPresignedUrl: async (uploadUrl, file) => {
    const response = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/pdf' },
      body: file,
    });
    if (!response.ok) {
      throw new Error(`Cloudflare R2 upload failed (${response.status}). Check bucket CORS policy.`);
    }
  },

  saveTopicUpload: async (subjectCode, payload) => {
    try {
      const res = await adminApi.post(`/syllabus-subjects/${subjectCode}/topics/save`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  removeTopicFile: async (subjectCode, topicCode) => {
    try {
      const res = await adminApi.delete(`/syllabus-subjects/${subjectCode}/topics/${topicCode}`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  clearSubjectFiles: async (subjectCode) => {
    try {
      const res = await adminApi.delete(`/syllabus-subjects/${subjectCode}/clear`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── Syllabus & Study Resources ─────────────────────────────────────
  getResources: async (params = {}) => {
    try {
      const res = await adminApi.get('/resources', { params });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  uploadResourceFile: async (formData) => {
    try {
      const res = await adminApi.post('/resources/upload-file', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  createResource: async (payload) => {
    try {
      const res = await adminApi.post('/resources', payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  updateResource: async (id, payload) => {
    try {
      const res = await adminApi.put(`/resources/${id}`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  deleteResource: async (id) => {
    try {
      const res = await adminApi.delete(`/resources/${id}`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  incrementResourceDownload: async (id) => {
    try {
      const res = await cadetApi.post(`/resources/${id}/download`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── Question Bank ──────────────────────────────────────────────────
  getQuestions: async (params = {}) => {
    try {
      const res = await adminApi.get('/questions', { params });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  createQuestion: async (payload) => {
    try {
      const res = await adminApi.post('/questions', payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  bulkCreateQuestions: async (questions) => {
    try {
      const res = await adminApi.post('/questions/bulk', { questions });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  updateQuestion: async (id, payload) => {
    try {
      const res = await adminApi.put(`/questions/${id}`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  deleteQuestion: async (id) => {
    try {
      const res = await adminApi.delete(`/questions/${id}`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  generateAIQuestions: async (params = {}) => {
    try {
      const res = await adminApi.post('/questions/ai-generate', params);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  checkQuestionRedundancy: async (subjectCode = 'all') => {
    try {
      const res = await adminApi.get('/questions/redundancy', { params: { subjectCode } });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── Mock & Unit Tests ──────────────────────────────────────────────
  getTests: async (params = {}) => {
    try {
      const res = await adminApi.get('/tests', { params });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getTestById: async (id) => {
    try {
      const res = await adminApi.get(`/tests/${id}`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  createTest: async (payload) => {
    try {
      const res = await adminApi.post('/tests', payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  updateTest: async (id, payload) => {
    try {
      const res = await adminApi.put(`/tests/${id}`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  deleteTest: async (id) => {
    try {
      const res = await adminApi.delete(`/tests/${id}`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getTestSubmissions: async (testId) => {
    try {
      const res = await adminApi.get(`/tests/${testId}/gradebook`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  submitTestAttempt: async (testId, payload) => {
    try {
      const res = await cadetApi.post(`/tests/${testId}/submit`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── Cadet Portal Tests ─────────────────────────────────────────────
  getCadetTests: async () => {
    try {
      const res = await cadetApi.get('/cadet/tests');
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getCadetTestById: async (id) => {
    try {
      const res = await cadetApi.get(`/tests/${id}`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getMySubmissions: async () => {
    try {
      const res = await cadetApi.get('/my-submissions');
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  clearMyMockSubmissions: async () => {
    try {
      const res = await cadetApi.delete('/my-submissions/mocks');
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  explainQuestion: async (payload) => {
    try {
      const res = await cadetApi.post('/explain-question', payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getCadetSyllabusSubjects: async (params = {}) => {
    try {
      const res = await cadetApi.get('/syllabus-subjects', { params });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getCadetResources: async (params = {}) => {
    try {
      const res = await cadetApi.get('/resources', { params });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getCadetPYQs: async (params = {}) => {
    try {
      const res = await cadetApi.get('/pyqs', { params });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── B & C Certificate PYQ Hub ──────────────────────────────────────
  getPYQs: async (params = {}) => {
    try {
      const res = await adminApi.get('/pyqs', { params });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  createPYQ: async (payload) => {
    try {
      const res = await adminApi.post('/pyqs', payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  updatePYQ: async (id, payload) => {
    try {
      const res = await adminApi.put(`/pyqs/${id}`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  deletePYQ: async (id) => {
    try {
      const res = await adminApi.delete(`/pyqs/${id}`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  incrementPYQDownload: async (id) => {
    try {
      const res = await cadetApi.post(`/pyqs/${id}/download`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },
};

export default learningApi;

