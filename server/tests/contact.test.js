import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

const payload = {
  fullName: 'Claire Beaumont',
  email: 'claire@example.test',
  phone: '+1 555 0100',
  topic: 'Suite Reservation Inquiry',
  message: 'I would love to ask about a quiet suite for next month.',
};

async function startApp(sendContactInquiry) {
  const app = createApp({ sendContactInquiry });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}/api/contact` };
}

test('contact endpoint delivers a validated inquiry and returns a generic success response', async (context) => {
  const calls = [];
  const { server, url } = await startApp(async (input) => calls.push(input));
  context.after(() => new Promise((resolve) => server.close(resolve)));

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
    body: JSON.stringify(payload),
  });
  const body = await response.json();

  assert.equal(response.status, 202);
  assert.deepEqual(body, {
    success: true,
    delivered: true,
    message: 'Thank you for reaching out. Our concierge team will be in touch soon.',
  });
  assert.deepEqual(calls, [{ ...payload, phone: payload.phone, website: '' }]);
});

test('contact endpoint hides provider delivery failures behind a generic response', async (context) => {
  const { server, url } = await startApp(async () => {
    throw new Error('SMTP secret and provider details must not be exposed');
  });
  context.after(() => new Promise((resolve) => server.close(resolve)));

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
    body: JSON.stringify(payload),
  });
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.equal(body.error.code, 'CONTACT_DELIVERY_FAILED');
  assert.equal(body.error.message.includes('SMTP secret'), false);
  assert.equal(body.error.message, 'We could not send your message right now. Please try again later or contact the concierge directly.');
});

test('contact endpoint validates input and silently accepts honeypot submissions', async (context) => {
  const calls = [];
  const { server, url } = await startApp(async (input) => calls.push(input));
  context.after(() => new Promise((resolve) => server.close(resolve)));

  const invalid = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
    body: JSON.stringify({ ...payload, message: 'short' }),
  });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error.code, 'VALIDATION_FAILED');

  const spam = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
    body: JSON.stringify({ ...payload, website: 'https://spam.example' }),
  });
  assert.equal(spam.status, 202);
  assert.equal((await spam.json()).delivered, false);
  assert.equal(calls.length, 0);
});
