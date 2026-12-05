import axios from 'axios';

// Keep local development usable without requiring every developer to create an
// env file. Vite proxies `/api` to the local Express server (see vite.config.js)
// and production can still provide an explicit absolute or same-origin URL.
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api';

const httpClient = axios.create({
  baseURL: apiBaseUrl,
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

function csrfCookie() {
  if (typeof document === 'undefined') return '';
  const cookie = document.cookie
    .split('; ')
    .find((item) => item.startsWith('elara_csrf='));
  return cookie ? decodeURIComponent(cookie.slice('elara_csrf='.length)) : '';
}

httpClient.interceptors.request.use((request) => {
  const method = (request.method || 'get').toLowerCase();
  if (!['get', 'head', 'options'].includes(method)) {
    const token = csrfCookie();
    if (token) {
      if (typeof request.headers?.set === 'function') {
        request.headers.set('X-CSRF-Token', token);
      } else {
        request.headers = { ...request.headers, 'X-CSRF-Token': token };
      }
    }
  }
  return request;
});

export default httpClient;
