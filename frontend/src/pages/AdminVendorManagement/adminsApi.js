import api from '../../shared/api/axios';

const adminsApi = {
  async listAdmins() {
    const res = await api.get('/users/admins');
    return res.data;
  },

  async getMyRecord() {
    const res = await api.get('/users/admins/me');
    return res.data;
  },

  async updateMyProfile(payload) {
    const res = await api.patch('/users/admins/me/profile', payload);
    return res.data;
  },

  async uploadMyPhoto(file) {
    const formData = new FormData();
    formData.append('photo', file);
    const res = await api.post('/users/me/photo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  async createAdmin(payload) {
    const res = await api.post('/users/admins', payload);
    return res.data;
  },

  async updateAdmin(id, payload) {
    const res = await api.patch(`/users/admins/${id}`, payload);
    return res.data;
  },

  async deleteAdmin(id) {
    const res = await api.delete(`/users/admins/${id}`);
    return res.data;
  },

  async updateAccess(id, permissions) {
    const res = await api.patch(`/users/admins/${id}/access`, { permissions });
    return res.data;
  },

  async updateStatus(id, status) {
    const res = await api.patch(`/users/admins/${id}/status`, { status });
    return res.data;
  },

  async setHandoverPermission(id, allow) {
    const res = await api.patch(`/users/admins/${id}/handover-permission`, { allow });
    return res.data;
  },

  async submitHandover(id, payload) {
    const res = await api.post(`/users/admins/${id}/handover`, payload);
    return res.data;
  },

  async cancelHandover(id) {
    const res = await api.post(`/users/admins/${id}/cancel-handover`);
    return res.data;
  },

  async resendInvite(id) {
    const res = await api.post(`/users/admins/${id}/resend-invite`);
    return res.data;
  },

  async listAuditLogs() {
    const res = await api.get('/users/admins/audit-logs');
    return res.data;
  },
};

export default adminsApi;
