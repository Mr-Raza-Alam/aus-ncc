import axios from 'axios';
import { applyAuthHeaders, clearStoredAuth, isPublicAuthUrl } from '../auth/sessionSync';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// ── Request interceptor ──────────────────────────────────────
api.interceptors.request.use(
  (config) => {
    // Prevent accidental duplicate '/api/api' prefixes
    if (config.url && config.url.startsWith('/api/')) {
      config.url = config.url.replace(/^\/api/, '');
    }

    return applyAuthHeaders(config, { includeActiveUnit: true });
  },
  (error) => Promise.reject(error)
);

// ── Response interceptor ─────────────────────────────────────
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.isSessionMismatch) {
      return Promise.reject(error);
    }

    // Only redirect if a protected request fails (NOT on auth endpoints like login/register)
    const requestUrl = error.config?.url || '';
    const isAuthEndpoint = isPublicAuthUrl(requestUrl);

    if (error.response && error.response.status === 401 && !isAuthEndpoint) {
      clearStoredAuth();

      const currentPath = window.location.pathname;
      const isAuthPage = currentPath.includes('/login') || currentPath.includes('/register') || currentPath.includes('/vendor');
      if (!isAuthPage) {
        window.location.href = '/entry-gate';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
