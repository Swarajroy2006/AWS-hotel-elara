import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SMTP_PROVIDER = 'brevo';
process.env.EMAIL_PROVIDER = 'brevo-smtp';
process.env.BREVO_SMTP_HOST = 'smtp-relay.brevo.com';
process.env.BREVO_SMTP_PORT = '587';
process.env.BREVO_SMTP_SECURE = 'false';
process.env.BREVO_SMTP_USER = 'test-login@smtp-brevo.example';
process.env.BREVO_SMTP_KEY = 'test-smtp-key';

const { environment } = await import('../src/config/environment.js');
const { createSmtpTransporter } = await import('../src/services/email-service.js');

test('Brevo SMTP provider selects its own server and credentials', () => {
  const transporter = createSmtpTransporter(environment.smtp);

  assert.equal(environment.smtp.provider, 'brevo-smtp');
  assert.equal(transporter.options.host, 'smtp-relay.brevo.com');
  assert.equal(transporter.options.port, 587);
  assert.equal(transporter.options.secure, false);
  assert.deepEqual(transporter.options.auth, {
    user: 'test-login@smtp-brevo.example',
    pass: 'test-smtp-key',
  });
});
