import axios from 'axios';
import { useAuthStore } from '../store/auth';

export const API_BASE_URL = import.meta.env.VITE_API_BASE ?? '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

export function buildApiPath(path: string) {
  if (/^(https?:|data:|blob:)/.test(path)) {
    return path;
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

export function resolveAssetUrl(path?: string | null) {
  if (!path) {
    return '';
  }

  if (/^(https?:|data:|blob:)/.test(path)) {
    return path;
  }

  if (path.startsWith('/')) {
    return path;
  }

  if (path.startsWith('/api/')) {
    return path;
  }

  return buildApiPath(path);
}

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  const existingAuthorization =
    typeof config.headers?.Authorization === 'string'
      ? config.headers.Authorization
      : typeof config.headers?.authorization === 'string'
        ? config.headers.authorization
        : '';

  if (token && !existingAuthorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = String(error.config?.url ?? '');
    const hadAuthorization = Boolean(error.config?.headers?.Authorization);
    const shouldLogout =
      error.response?.status === 401 &&
      (hadAuthorization ||
        requestUrl.startsWith('/admin') ||
        requestUrl.startsWith('/auth/me'));

    if (shouldLogout) {
      useAuthStore.getState().logout();
    }
    return Promise.reject(error);
  },
);
