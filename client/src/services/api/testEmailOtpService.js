import httpClient from './httpClient.js';

export async function sendTestEmailOtp(email) {
  const response = await httpClient.post('/test-email-otp/send', { email });
  return response.data;
}

export async function verifyTestEmailOtp(email, code) {
  const response = await httpClient.post('/test-email-otp/verify', { email, code });
  return response.data;
}
