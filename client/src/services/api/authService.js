import httpClient from './httpClient.js';

export async function registerGuest(payload) {
  const response = await httpClient.post('/auth/register', payload);
  return response.data;
}

export async function confirmGuestRegistration(payload) {
  const response = await httpClient.post('/auth/verify-email', payload);
  return response.data;
}

export async function verifyGuestPhone(payload) {
  const response = await httpClient.post('/auth/verify-phone', payload);
  return response.data;
}

export async function resendEmailOtp(email) {
  const response = await httpClient.post('/auth/resend-email-otp', { email });
  return response.data;
}

export async function resendMobileOtp(email) {
  const response = await httpClient.post('/auth/resend-mobile-otp', { email });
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

export async function changeCurrentPassword(payload) {
  const response = await httpClient.post('/auth/change-password', payload);
  return response.data;
}

export async function requestEmailChange(email) {
  const response = await httpClient.post('/auth/me/change-email', { email });
  return response.data;
}

export async function verifyEmailChange(code) {
  const response = await httpClient.post('/auth/me/verify-email-change', { code });
  return response.data;
}

export async function requestPhoneChange(phoneNumber) {
  const response = await httpClient.post('/auth/me/change-phone', { phoneNumber });
  return response.data;
}

export async function verifyPhoneChange(code) {
  const response = await httpClient.post('/auth/me/verify-phone-change', { code });
  return response.data;
}
