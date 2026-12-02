import axios from 'axios';

const httpClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api',
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshRequest = null;

httpClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;
    const isAuthRequest = request?.url?.startsWith('/auth/');
    if (error.response?.status !== 401 || !request || request._sessionRetried || isAuthRequest) {
      return Promise.reject(error);
    }

    request._sessionRetried = true;
    try {
      if (!refreshRequest) {
        refreshRequest = httpClient.post('/auth/refresh').finally(() => {
          refreshRequest = null;
        });
      }
      await refreshRequest;
      return httpClient(request);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  }
);

export default httpClient;
