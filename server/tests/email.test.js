import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SMTP_PROVIDER = 'ses';
process.env.EMAIL_PROVIDER = 'ses';
process.env.SMTP_HOST = 'email-smtp.ap-south-1.amazonaws.com';
process.env.SMTP_PORT = '587';
process.env.SMTP_SECURE = 'false';
process.env.SMTP_USER = 'test-smtp-user';
process.env.SMTP_PASS = 'test-smtp-pass';
process.env.SMTP_FROM = 'no-reply@hotelelara.xyz';
process.env.EMAIL_ENABLED = 'true';

const {
  sendEmail,
  sendRegistrationOtp,
  sendBookingConfirmation,
  setSmtpTransporterForTests,
} = await import('../src/services/email-service.js');
const { environment } = await import('../src/config/environment.js');

test.after(() => setSmtpTransporterForTests());

test('SES SMTP sends HTML and text and requires an accepted recipient', async () => {
  assert.equal(environment.smtp.provider, 'ses');
  setSmtpTransporterForTests({
    async sendMail() {
      return { accepted: ['guest@example.test'], messageId: 'ses-test-1' };
    },
  });

  const result = await sendEmail({
    to: 'guest@example.test',
    subject: 'Test',
    text: 'Hotel Elara test',
    html: '<p>Hotel Elara test</p>',
  });
  assert.equal(result.accepted.length, 1);
  assert.equal(result.messageId, 'ses-test-1');

  setSmtpTransporterForTests({
    async sendMail() {
      return { accepted: [], rejected: ['guest@example.test'], messageId: 'rejected' };
    },
  });
  await assert.rejects(
    sendEmail({ to: 'guest@example.test', subject: 'Test', text: 'Test', html: '<p>Test</p>' }),
    (error) => error.code === 'EMAIL_DELIVERY_FAILED'
  );
});

test('missing SMTP credentials produce a configuration error without exposing values', async () => {
  const previousPass = environment.smtp.pass;
  environment.smtp.pass = '';
  try {
    await assert.rejects(
      sendEmail({ to: 'guest@example.test', subject: 'Test', text: 'Test', html: '<p>Test</p>' }),
      (error) => error.code === 'EMAIL_CONFIGURATION_ERROR'
        && /SMTP_PASS/.test(error.message)
        && !error.message.includes(previousPass)
    );
  } finally {
    environment.smtp.pass = previousPass;
  }
});

test('OTP and booking templates include subjects and plain-text alternatives', async () => {
  const messages = [];
  setSmtpTransporterForTests({
    async sendMail(message) {
      messages.push(message);
      return { accepted: [message.to], messageId: `ses-${messages.length}` };
    },
  });

  await sendRegistrationOtp({
    to: 'guest@example.test',
    firstName: 'Elara',
    code: '123456',
  });
  await sendBookingConfirmation({
    to: 'guest@example.test',
    firstName: 'Elara',
    booking: {
      roomName: 'Elara Canopy Suite',
      checkIn: '2027-01-10',
      checkOut: '2027-01-12',
      guestCount: 2,
      currency: 'USD',
      totalPrice: 1360,
    },
  });

  assert.match(messages[0].subject, /Verify your Hotel Elara account/i);
  assert.ok(messages[0].text.includes('123456'));
  assert.match(messages[0].text, /expires in five minutes/i);
  assert.match(messages[0].text, /Never share it/i);
  assert.match(messages[0].html, /Never share it/i);
  assert.match(messages[1].subject, /Booking confirmed/i);
  assert.ok(messages[1].text.includes('Elara Canopy Suite'));
  assert.ok(messages[1].text.includes('$1,360'));

  await sendBookingConfirmation({
    to: 'guest@example.test',
    firstName: 'Elara',
    booking: {
      roomName: 'Elara Canopy Suite',
      checkIn: '2027-01-10',
      checkOut: '2027-01-12',
      guestCount: 2,
      currency: 'INR',
      totalPrice: 126452,
    },
  });
  assert.ok(messages[2].text.includes('₹1,26,452'));
});

test('SMTP authentication and connection failures are mapped safely', async () => {
  setSmtpTransporterForTests({
    async sendMail() {
      const error = new Error('Authentication failed');
      error.code = 'EAUTH';
      throw error;
    },
  });
  await assert.rejects(
    sendEmail({ to: 'guest@example.test', subject: 'Test', text: 'Test', html: '<p>Test</p>' }),
    (error) => error.code === 'SMTP_AUTHENTICATION_FAILED'
  );

  setSmtpTransporterForTests({
    async sendMail() {
      const error = new Error('Connection refused');
      error.code = 'ECONNECTION';
      throw error;
    },
  });
  await assert.rejects(
    sendEmail({ to: 'guest@example.test', subject: 'Test', text: 'Test', html: '<p>Test</p>' }),
    (error) => error.code === 'SMTP_CONNECTION_FAILED'
  );

  setSmtpTransporterForTests({
    async sendMail() {
      const error = new Error('SMTP timed out');
      error.code = 'ETIMEDOUT';
      throw error;
    },
  });
  await assert.rejects(
    sendEmail({ to: 'guest@example.test', subject: 'Test', text: 'Test', html: '<p>Test</p>' }),
    (error) => error.code === 'SMTP_CONNECTION_FAILED'
  );
});
