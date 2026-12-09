import axios from 'axios';

const fallbackApiBase = import.meta.env.PROD ? '/api' : 'http://localhost:5000/api';
const rawApiBase = (import.meta.env.VITE_API_BASE_URL || fallbackApiBase)
  .trim()
  .replace(/\/+$/, '');
const API_BASE_URL =
  rawApiBase.endsWith('/api') || rawApiBase.startsWith('/')
    ? rawApiBase
    : `${rawApiBase}/api`;

const TOKEN_STORAGE_KEY = 'tv_session_token';

let unauthorizedHandler = null;

export function registerUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function setAuthToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getAuthToken() {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY);
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 65000
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    const isAuthProbe =
      url.includes('/auth/login') || url.includes('/auth/register') || url.includes('/auth/me');

    if (status === 401 && !isAuthProbe && unauthorizedHandler) {
      setAuthToken(null);
      unauthorizedHandler();
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err, fallback = 'An unexpected error occurred.') {
  return err?.response?.data?.message || err?.message || fallback;
}
