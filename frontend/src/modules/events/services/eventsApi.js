import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: `${BASE_URL.replace(/\/$/, '')}/events`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('aus_ncc_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const activeUnit = localStorage.getItem('aus_ncc_active_unit');
  if (activeUnit) config.headers['x-active-unit'] = activeUnit;
  return config;
});

function extractError(err) {
  return err?.response?.data?.message || err?.message || 'An unexpected error occurred.';
}

export const eventsApi = {
  // ── Overview ───────────────────────────────────────────────────────────────
  getOverview: async (unit) => {
    try {
      const res = await api.get('/overview', { params: { unit } });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── Camp Notices ───────────────────────────────────────────────────────────
  getNotices: async (params = {}) => {
    try {
      const res = await api.get('/notices', { params });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getNoticeById: async (id) => {
    try {
      const res = await api.get(`/notices/${id}`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  createNotice: async (payload) => {
    try {
      const res = await api.post('/notices', payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  updateNotice: async (id, payload) => {
    try {
      const res = await api.put(`/notices/${id}`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  deleteNotice: async (id) => {
    try {
      const res = await api.delete(`/notices/${id}`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── Cadet Application / Expression of Interest ─────────────────────────────
  applyForCamp: async (campId, payload = {}) => {
    try {
      const res = await api.post(`/notices/${campId}/apply`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  markCampFormSubmitted: async (campId, submitted = true) => {
    try {
      const res = await api.patch(`/notices/${campId}/camp-form`, { submitted });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── Admin Nomination Engine ────────────────────────────────────────────────
  nominateCadets: async (campId, nominations, notifyByEmail = false) => {
    try {
      const res = await api.post(`/notices/${campId}/nominate`, { nominations, notifyByEmail });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── Post-Camp Feedback & Verification ──────────────────────────────────────
  submitPostCampFeedback: async (campId, payload) => {
    try {
      const res = await api.post(`/notices/${campId}/feedback`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  verifyPostCampFeedback: async (campId, cadetId, payload) => {
    try {
      const res = await api.post(`/notices/${campId}/verify-feedback/${cadetId}`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── Past Camp Claims (Mid-Tenure Transition) ───────────────────────────────
  claimPastCamp: async (payload) => {
    try {
      const res = await api.post('/claims', payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getClaims: async (status = 'all') => {
    try {
      const res = await api.get('/claims', { params: { status } });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  verifyClaim: async (claimId, payload) => {
    try {
      const res = await api.post(`/claims/${claimId}/verify`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── Master Unit Camp Ledger ────────────────────────────────────────────────
  getLedger: async (params = {}) => {
    try {
      const res = await api.get('/ledger', { params });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ── Roll of Honour ─────────────────────────────────────────────────────────
  getRollOfHonour: async () => {
    try {
      const res = await api.get('/roll-of-honour');
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ── Institutional Events & AI Strategy Engine ─────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════

  getCalendar: async (params = {}) => {
    try {
      const res = await api.get('/calendar', { params });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getInstitutionalEvents: async (params = {}) => {
    try {
      const res = await api.get('/institutional', { params });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  getInstitutionalEventById: async (id) => {
    try {
      const res = await api.get(`/institutional/${id}`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  createInstitutionalEventDraft: async (payload) => {
    try {
      const res = await api.post('/institutional', payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  updateInstitutionalEventDraft: async (id, payload) => {
    try {
      const res = await api.put(`/institutional/${id}`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  approveAndPublishEvent: async (id, payload = {}) => {
    try {
      const res = await api.post(`/institutional/${id}/publish`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  deleteInstitutionalEvent: async (id) => {
    try {
      const res = await api.delete(`/institutional/${id}`);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  volunteerForEvent: async (id, rolePreference) => {
    try {
      const res = await api.post(`/institutional/${id}/volunteer`, { rolePreference });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  nominateEventSquad: async (id, nominations) => {
    try {
      const res = await api.post(`/institutional/${id}/nominate`, { nominations });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  updateEventRoles: async (id, roleQuotas) => {
    try {
      const res = await api.put(`/institutional/${id}/roles`, { roleQuotas });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  setReportingTime: async (id, reportingTime) => {
    try {
      const res = await api.put(`/institutional/${id}/reporting-time`, { reportingTime });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  markEventAttendance: async (id, attendanceRecords) => {
    try {
      const res = await api.post(`/institutional/${id}/attendance`, { attendanceRecords });
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  saveEventDossier: async (id, payload) => {
    try {
      const res = await api.post(`/institutional/${id}/dossier`, payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },

  generateAIEventPlan: async (payload) => {
    try {
      const res = await api.post('/ai-plan', payload);
      return res.data;
    } catch (err) { throw new Error(extractError(err)); }
  },
};

