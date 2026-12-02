import axios from 'axios';

/**
 * Shared Axios HTTP client prepared for Phase 2 Express backend & Amazon Cognito JWT auth.
 */
const httpClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Phase 2 hook: attach Amazon Cognito bearer token when auth context is wired.
httpClient.interceptors.request.use((config) => {
  const token = window.sessionStorage.getItem('elara_access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default httpClient;

