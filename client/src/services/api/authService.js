import httpClient from './httpClient.js';

export async function registerGuest(payload) {
  const response = await httpClient.post('/auth/register', payload);
  return response.data;
}

export async function confirmGuestRegistration(payload) {
  const response = await httpClient.post('/auth/verify-email', payload);
  return response.data;
}

export async function verifyRegistrationContact(payload) {
  const response = await httpClient.post('/auth/verify-registration', payload);
  return response.data;
}

export async function verifyGuestPhone(payload) {
  const response = await httpClient.post('/auth/verify-phone', payload);
  return response.data;
}

export async function resendRegistrationOtp(payload) {
  const response = await httpClient.post('/auth/resend-registration-otp', payload);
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

export async function sendLoginOtp(payload) {
  const response = await httpClient.post('/auth/login/send-otp', payload);
  return response.data;
}

export async function verifyLoginOtp(payload) {
  const response = await httpClient.post('/auth/login/verify-otp', payload);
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

export async function uploadProfilePhoto(file) {
  const formData = new FormData();
  formData.append('photo', file);
  const response = await httpClient.post('/auth/me/profile-photo', formData, {
    headers: { 'Content-Type': undefined },
  });
  return response.data;
}

export async function removeProfilePhoto() {
  const response = await httpClient.delete('/auth/me/profile-photo');
  return response.data;
}

export async function requestPasswordReset(payload) {
  const body = typeof payload === 'string' ? { email: payload } : payload;
  const response = await httpClient.post('/auth/forgot-password', body);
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

export async function requestEmailChange(email, currentPassword) {
  const response = await httpClient.post('/auth/me/change-email', { email, currentPassword });
  return response.data;
}

export async function verifyEmailChange(code) {
  const response = await httpClient.post('/auth/me/verify-email-change', { code });
  return response.data;
}

export async function requestPhoneChange(phoneNumber, currentPassword) {
  const response = await httpClient.post('/auth/me/change-phone', { phoneNumber, currentPassword });
  return response.data;
}

export async function verifyPhoneChange(code) {
  const response = await httpClient.post('/auth/me/verify-phone-change', { code });
  return response.data;
}
