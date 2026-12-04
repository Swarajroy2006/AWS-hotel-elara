import httpClient from './httpClient.js';

export async function sendTestOtp(phoneNumber) {
  const response = await httpClient.post('/test-otp/send', { phoneNumber });
  return response.data;
}

export async function verifyTestOtp(phoneNumber, code) {
  const response = await httpClient.post('/test-otp/verify', { phoneNumber, code });
  return response.data;
}
