import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

// Candidate HTTP client
const candidateApi = axios.create({
  baseURL: `${BASE_URL.replace(/\/$/, '')}/selection`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

candidateApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('aus_ncc_candidate_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Admin HTTP client
const adminApi = axios.create({
  baseURL: `${BASE_URL.replace(/\/$/, '')}/selection`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

adminApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('aus_ncc_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const activeUnit = localStorage.getItem('aus_ncc_active_unit');
  if (activeUnit) {
    config.headers['x-active-unit'] = activeUnit;
  }
  return config;
});

export const selectionApi = {
  // ── Public Settings (No Auth Required) ────────────────────
  getPublicSettings: async (unit = '3AB', cycleYear = '2026-2027') => {
    const res = await candidateApi.get('/public-settings', { params: { unit, cycleYear } });
    return res.data;
  },

  // ── Candidate Actions ─────────────────────────────────────
  sendCandidateRegisterOtp: async (payload) => {
    const res = await candidateApi.post('/register/send-otp', payload);
    return res.data;
  },

  candidateRegister: async (payload) => {
    const res = await candidateApi.post('/register', payload);
    return res.data;
  },

  candidateLogin: async (payload) => {
    const res = await candidateApi.post('/login', payload);
    return res.data;
  },

  verifyCandidateForgotPassword: async (payload) => {
    const res = await candidateApi.post('/forgot-password/verify', payload);
    return res.data;
  },

  candidateForgotPassword: async (payload) => {
    const res = await candidateApi.post('/forgot-password', payload);
    return res.data;
  },

  candidateOnboarding: async (payload) => {
    const res = await candidateApi.post('/onboarding', payload);
    return res.data;
  },

  getCandidateProfile: async () => {
    const res = await candidateApi.get('/me');
    return res.data;
  },

  submitRegimentalNo: async (regimentalNo) => {
    const res = await candidateApi.post('/regimental-no', { regimentalNo });
    return res.data;
  },

  // ── Admin Command Actions ──────────────────────────────────
  getOverview: async (unit = '3AB', cycleYear = '2026-2027') => {
    const res = await adminApi.get('/overview', { params: { unit, cycleYear } });
    return res.data;
  },

  getApplicants: async (params = {}) => {
    const res = await adminApi.get('/applicants', { params });
    return res.data;
  },

  saveApplicantScore: async (applicantId, round, scoreData) => {
    const res = await adminApi.post(`/applicants/${applicantId}/score`, {
      round,
      scoreData,
    });
    return res.data;
  },

  batchSaveScores: async (payload) => {
    const res = await adminApi.post('/scores/batch', payload);
    return res.data;
  },

  updateApplicantStatus: async (applicantId, status) => {
    const res = await adminApi.patch(`/applicants/${applicantId}/status`, { status });
    return res.data;
  },

  togglePhysicalFormReceived: async (applicantId, received) => {
    const res = await adminApi.patch(`/applicants/${applicantId}/physical-form`, { received });
    return res.data;
  },

  toggleForwardedToUnit: async (applicantId, forwarded) => {
    const res = await adminApi.patch(`/applicants/${applicantId}/forward-unit`, { forwarded });
    return res.data;
  },

  bulkTogglePhysicalFormReceived: async (applicantIds, received) => {
    const res = await adminApi.patch('/applicants/bulk-physical-form', { applicantIds, received });
    return res.data;
  },

  notifyApplicantsStatus: async (payload = {}) => {
    const res = await adminApi.post('/applicants/notify-status', payload);
    return res.data;
  },

  bulkToggleForwardedToUnit: async (applicantIds, forwarded) => {
    const res = await adminApi.patch('/applicants/bulk-forward-unit', { applicantIds, forwarded });
    return res.data;
  },

  getSettings: async (unit = '3AB', cycleYear = '2026-2027') => {
    const res = await adminApi.get('/settings', { params: { unit, cycleYear } });
    return res.data;
  },

  updateSettings: async (settings) => {
    const res = await adminApi.put('/settings', settings);
    return res.data;
  },

  uploadEnrollmentFormPdf: async (formData) => {
    const res = await adminApi.post('/settings/upload-form', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  getExportCsvUrl: (unit = '3AB', cycleYear = '2026-2027', wing = 'ALL', status = 'ALL') => {
    const token = localStorage.getItem('aus_ncc_token');
    return `${BASE_URL.replace(/\/$/, '')}/selection/export-csv?unit=${unit}&cycleYear=${cycleYear}&wing=${wing}&status=${status}&token=${token}`;
  },

  // ── Pipeline 2: Rank Selection & Promotion (2nd-Year Cadets) ──
  getRankCandidates: async (params = {}) => {
    const res = await adminApi.get('/rank-candidates', { params });
    return res.data;
  },

  syncRankCandidates: async (payload = {}) => {
    const res = await adminApi.post('/rank-candidates/sync', payload);
    return res.data;
  },

  batchSaveRankScores: async (payload) => {
    const res = await adminApi.post('/rank-scores/batch', payload);
    return res.data;
  },

  saveRankAllocations: async (payload) => {
    const res = await adminApi.post('/rank-allocations', payload);
    return res.data;
  },

  promulgateRanks: async (payload = {}) => {
    const res = await adminApi.post('/rank-promulgate', payload);
    return res.data;
  },

  getThirdYearRankCadets: async (params = {}) => {
    const res = await adminApi.get('/third-year-ranks', { params });
    return res.data;
  },

  promulgateThirdYearRanks: async (payload = {}) => {
    const res = await adminApi.post('/third-year-ranks/promulgate', payload);
    return res.data;
  },

  updatePipeline2Settings: async (settings, unit = '3AB', cycleYear = '2026-2027') => {
    const res = await adminApi.put('/pipeline2-settings', settings, {
      params: { unit, cycleYear },
    });
    return res.data;
  },
};

export default selectionApi;

