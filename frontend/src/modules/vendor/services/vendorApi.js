import api from '../../../shared/api/axios';

function getVendorAuthHeaders() {
  try {
    const token = localStorage.getItem('aus_ncc_vendor_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

const vendorApi = {
  // ── Vendor Portal (Vendor JWT) ────────────────────────────────────────────
  sendRegisterOtp: async (data) => {
    const res = await api.post('/api/vendor/register/send-otp', data);
    return res.data;
  },

  register: async (data) => {
    const res = await api.post('/api/vendor/register', data);
    return res.data;
  },

  login: async (data) => {
    const res = await api.post('/api/vendor/login', data);
    return res.data;
  },

  sendForgotOtp: async (data) => {
    const res = await api.post('/api/vendor/forgot-password/send-otp', data);
    return res.data;
  },

  verifyForgotOtp: async (data) => {
    const res = await api.post('/api/vendor/forgot-password/verify', data);
    return res.data;
  },

  forgotPassword: async (data) => {
    const res = await api.post('/api/vendor/forgot-password', data);
    return res.data;
  },

  onboard: async (data) => {
    const res = await api.post('/api/vendor/onboarding', data, {
      headers: getVendorAuthHeaders(),
    });
    return res.data;
  },

  getDashboard: async () => {
    const res = await api.get('/api/vendor/dashboard', {
      headers: getVendorAuthHeaders(),
    });
    return res.data;
  },

  recordPayment: async (data) => {
    const res = await api.post('/api/vendor/payment', data, {
      headers: getVendorAuthHeaders(),
    });
    return res.data;
  },

  // ── Admin Vendor Management (Admin JWT + active unit header) ──────────────
  adminListContacts: async (unit) => {
    const res = await api.get('/api/vendor/admin/contacts', { params: unit ? { unit } : undefined });
    return res.data;
  },

  adminCreateContact: async (payload) => {
    const res = await api.post('/api/vendor/admin/contacts', payload);
    return res.data;
  },

  adminUpdateContact: async (id, payload) => {
    const res = await api.put(`/api/vendor/admin/contacts/${id}`, payload);
    return res.data;
  },

  adminDeleteContact: async (id, unit) => {
    const res = await api.delete(`/api/vendor/admin/contacts/${id}`, { params: unit ? { unit } : undefined });
    return res.data;
  },

  adminListReports: async (unit) => {
    const res = await api.get('/api/vendor/admin/reports', { params: unit ? { unit } : undefined });
    return res.data;
  },

  adminCreateReport: async (formData) => {
    const res = await api.post('/api/vendor/admin/reports', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  adminDeleteReport: async (id, unit) => {
    const res = await api.delete(`/api/vendor/admin/reports/${id}`, { params: unit ? { unit } : undefined });
    return res.data;
  },

  adminListPayments: async (unit) => {
    const res = await api.get('/api/vendor/admin/payments', { params: unit ? { unit } : undefined });
    return res.data;
  },

  adminVerifyPayment: async (vendorId, paymentId, verified) => {
    const res = await api.patch(`/api/vendor/admin/payments/${vendorId}/${paymentId}/verify`, { verified });
    return res.data;
  },
};

export default vendorApi;
