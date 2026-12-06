import api from '../../../shared/api/axios';

const vendorApi = {
  register: async (data) => {
    const res = await api.post('/api/vendor/register', data);
    return res.data;
  },

  login: async (data) => {
    const res = await api.post('/api/vendor/login', data);
    return res.data;
  },

  forgotPassword: async (data) => {
    const res = await api.post('/api/vendor/forgot-password', data);
    return res.data;
  },

  onboard: async (data) => {
    const res = await api.post('/api/vendor/onboarding', data);
    return res.data;
  },

  getDashboard: async (vendorId) => {
    const res = await api.get('/api/vendor/dashboard', { params: { vendorId } });
    return res.data;
  },

  recordPayment: async (data) => {
    const res = await api.post('/api/vendor/payment', data);
    return res.data;
  },
};

export default vendorApi;
