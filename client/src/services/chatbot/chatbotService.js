import httpClient from '../api/httpClient.js';

export async function sendElarynMessage({ sessionId, message }) {
  const response = await httpClient.post('/chatbot/messages', {
    sessionId,
    message,
  });
  return response.data;
}
