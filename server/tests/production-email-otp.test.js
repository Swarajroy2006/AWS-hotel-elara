import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

process.env.NODE_ENV = 'production';
process.env.DATA_STORE = 'dynamodb';
process.env.AWS_REGION = 'ap-south-1';
process.env.DYNAMODB_TABLE_NAME = 'hotel-elara-test';
process.env.CLIENT_ORIGINS = 'https://hotelelara.xyz';
process.env.AUTH_HMAC_SECRET = 'test-auth-hmac-secret-0123456789abcdef';
process.env.INDIAHOST_OTP_TEST_PAGE_ENABLED = 'true';

const { MemoryRepository } = await import('../src/repositories/memory-repository.js');
const { createApp } = await import('../src/app.js');

function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

function createSession(user, token, csrfToken) {
  return {
    tokenHash: hash(token),
    userId: user.userId,
    authVersion: user.authVersion,
    csrfHash: hash(csrfToken),
    expiresAtEpoch: Math.floor(Date.now() / 1000) + 3600,
    lastActivityAt: new Date().toISOString(),
  };
}

test('production email OTP tests require an administrator and support send and verify', async (context) => {
  const repository = new MemoryRepository({ seedRooms: false });
  const admin = {
    userId: 'admin-1',
    firstName: 'Test',
    lastName: 'Admin',
    email: 'admin@example.test',
    normalizedEmail: 'admin@example.test',
    phoneNumber: '+919876543210',
    normalizedPhoneNumber: '+919876543210',
    phoneVerified: false,
    emailVerified: true,
    role: 'ADMIN',
    accountStatus: 'ACTIVE',
    authVersion: 0,
  };
  const guest = {
    ...admin,
    userId: 'guest-1',
    email: 'guest@example.test',
    normalizedEmail: 'guest@example.test',
    phoneNumber: '+919123456789',
    normalizedPhoneNumber: '+919123456789',
    role: 'GUEST',
  };
  await repository.createUser(admin);
  await repository.createUser(guest);

  const sessions = new Map([
    ['admin-session', createSession(admin, 'admin-session', 'admin-csrf')],
    ['guest-session', createSession(guest, 'guest-session', 'guest-csrf')],
  ]);
  const sentEmails = [];
  const verifiedEmails = [];
  const app = createApp({
    repository,
    authService: {
      async getSession(_repository, token) {
        return sessions.get(token) || null;
      },
    },
    testEmailOtpService: {
      async sendOtp(_repository, email) {
        sentEmails.push(email);
        return {
          message: 'A test verification code was accepted by the SMTP server.',
          resendAfterEpoch: 1_800_000_060,
          expiresAtEpoch: 1_800_000_300,
        };
      },
      async verifyOtp(_repository, email, code) {
        verifiedEmails.push({ email, code });
        return { verified: true, message: 'The email address was verified.' };
      },
    },
  });
  const server = app.listen(0);
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once('listening', resolve));

  async function post(path, token, csrfToken, body) {
    return fetch(`http://127.0.0.1:${server.address().port}/api/test-email-otp/${path}`, {
      method: 'POST',
      headers: {
        origin: 'https://hotelelara.xyz',
        'content-type': 'application/json',
        ...(token ? { cookie: `elara_session=${token}; elara_csrf=${csrfToken}` } : {}),
        ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  const unauthenticated = await post('send', null, null, { email: 'guest@example.com' });
  assert.equal(unauthenticated.status, 401);

  const guestResponse = await post(
    'send',
    'guest-session',
    'guest-csrf',
    { email: 'guest@example.com' }
  );
  assert.equal(guestResponse.status, 403);
  assert.equal((await guestResponse.json()).error.code, 'ADMIN_REQUIRED');

  const sendResponse = await post(
    'send',
    'admin-session',
    'admin-csrf',
    { email: 'Guest@Example.com' }
  );
  assert.equal(sendResponse.status, 200);
  assert.equal((await sendResponse.json()).success, true);
  assert.deepEqual(sentEmails, ['guest@example.com']);

  const verifyResponse = await post(
    'verify',
    'admin-session',
    'admin-csrf',
    { email: 'Guest@Example.com', code: '123456' }
  );
  assert.equal(verifyResponse.status, 200);
  assert.deepEqual(verifiedEmails, [{ email: 'guest@example.com', code: '123456' }]);
});
