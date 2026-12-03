import httpClient from './httpClient.js';

export async function registerGuest(payload) {
  const response = await httpClient.post('/auth/register', payload);
  return response.data;
}

export async function confirmGuestRegistration(payload) {
  const response = await httpClient.post('/auth/confirm', payload);
  return response.data;
}

export async function signIn(payload, { admin = false } = {}) {
  const endpoint = admin ? '/auth/admin-login' : '/auth/login';
  const response = await httpClient.post(endpoint, payload);
  return response.data;
}

export async function signOut() {
  await httpClient.post('/auth/logout');
}

export async function getCurrentProfile() {
  const response = await httpClient.get('/auth/me');
  return response.data;
}

export async function updateCurrentProfile(payload) {
  const response = await httpClient.patch('/auth/me', payload);
  return response.data;
}

export async function requestPasswordReset(email) {
  const response = await httpClient.post('/auth/forgot-password', { email });
  return response.data;
}

export async function resetPassword(payload) {
  const response = await httpClient.post('/auth/reset-password', payload);
  return response.data;
}
