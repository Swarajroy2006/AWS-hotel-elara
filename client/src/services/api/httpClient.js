import axios from 'axios';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
if (!apiBaseUrl) {
  throw new Error('VITE_API_BASE_URL must be configured.');
}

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
