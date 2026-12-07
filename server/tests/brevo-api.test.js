import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.EMAIL_PROVIDER = 'brevo-api';
process.env.BREVO_API_KEY = 'test-brevo-api-key';
process.env.SMTP_FROM = 'no-reply@hotelelara.xyz';
process.env.SMTP_FROM_NAME = 'Hotel Elara';
process.env.EMAIL_ENABLED = 'true';

const { environment } = await import('../src/config/environment.js');
const {
  sendContactInquiry,
  sendEmail,
  setBrevoFetchForTests,
  verifyEmailProvider,
} = await import('../src/services/email-service.js');

test.after(() => setBrevoFetchForTests());

test('Brevo API provider verifies credentials over HTTPS', async () => {
  let request;
  setBrevoFetchForTests(async (url, options) => {
    request = { url, options };
    return { ok: true, status: 200 };
  });

  const result = await verifyEmailProvider();

  assert.deepEqual(result, { verified: true });
  assert.equal(request.url, 'https://api.brevo.com/v3/account');
  assert.equal(request.options.method, 'GET');
  assert.equal(request.options.headers['api-key'], 'test-brevo-api-key');
});

test('Brevo API sends the selected sender and message and returns the provider ID', async () => {
  let request;
  setBrevoFetchForTests(async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      status: 201,
      async json() {
        return { messageId: '<brevo-test-1>' };
      },
    };
  });

  const result = await sendEmail({
    to: 'guest@example.test',
    subject: 'Test',
    text: 'Plain text',
    html: '<p>HTML</p>',
    replyTo: 'support@hotelelara.xyz',
  });

  assert.equal(environment.email.provider, 'brevo-api');
  assert.equal(request.url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers['api-key'], 'test-brevo-api-key');
  assert.deepEqual(JSON.parse(request.options.body), {
    sender: { name: 'Hotel Elara', email: 'no-reply@hotelelara.xyz' },
    to: [{ email: 'guest@example.test' }],
    subject: 'Test',
    textContent: 'Plain text',
    htmlContent: '<p>HTML</p>',
    replyTo: { email: 'support@hotelelara.xyz' },
  });
  assert.deepEqual(result, {
    messageId: '<brevo-test-1>',
    accepted: ['guest@example.test'],
  });
});

test('Brevo API authentication failures are mapped without exposing provider details', async () => {
  setBrevoFetchForTests(async () => ({
    ok: false,
    status: 401,
    async json() {
      throw new Error('provider response must not be read');
    },
  }));

  await assert.rejects(
    verifyEmailProvider(),
    (error) => error.code === 'BREVO_API_AUTHENTICATION_FAILED'
      && !error.message.includes('provider response')
  );
});

test('sendContactInquiry delivers to both info@hotelelara.xyz and admin@hotelelara.xyz', async () => {
  let request;
  setBrevoFetchForTests(async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      status: 201,
      async json() {
        return { messageId: '<brevo-contact-1>' };
      },
    };
  });

  const result = await sendContactInquiry({
    fullName: 'Ananya Sen',
    email: 'ananya@example.test',
    phone: '+91 98765 43210',
    topic: 'Suite Reservation Inquiry',
    message: 'Looking for a suite next month.',
  });

  const body = JSON.parse(request.options.body);
  assert.deepEqual(body.to, [
    { email: 'info@hotelelara.xyz' },
    { email: 'admin@hotelelara.xyz' },
  ]);
  assert.deepEqual(body.replyTo, { email: 'ananya@example.test' });
  assert.deepEqual(result.accepted, ['info@hotelelara.xyz', 'admin@hotelelara.xyz']);
});
