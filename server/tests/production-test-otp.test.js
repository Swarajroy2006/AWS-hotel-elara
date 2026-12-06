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
process.env.INDIAHOST_OTP_USERNAME = 'otp-test@example.test';
process.env.INDIAHOST_OTP_KEY = 'test-provider-key';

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

test('production SMS tests require an admin but do not require a verified admin phone', async (context) => {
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
  const sentNumbers = [];
  const verifiedNumbers = [];
  const app = createApp({
    repository,
    authService: {
      async getSession(_repository, token) {
        return sessions.get(token) || null;
      },
    },
    testOtpService: {
      async sendOtp(_repository, phoneNumber) {
        sentNumbers.push(phoneNumber);
        if (phoneNumber === '9123456788') {
          return {
            message: 'DLT PROVIDER did not confirm delivery.',
            deliveryStatus: 'unconfirmed',
          };
        }
        return { message: 'A new verification code was sent.' };
      },
      async verifyOtp(_repository, phoneNumber) {
        verifiedNumbers.push(phoneNumber);
        return { verified: true, message: 'The mobile number was verified.' };
      },
    },
  });
  const server = app.listen(0);
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once('listening', resolve));

  async function post(path, token, csrfToken, body) {
    return fetch(`http://127.0.0.1:${server.address().port}/api/test-otp/${path}`, {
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

  const unauthenticated = await post('send', null, null, { phoneNumber: '9876543210' });
  assert.equal(unauthenticated.status, 401);

  const guestResponse = await post(
    'send',
    'guest-session',
    'guest-csrf',
    { phoneNumber: '9876543210' }
  );
  assert.equal(guestResponse.status, 403);
  assert.equal((await guestResponse.json()).error.code, 'ADMIN_REQUIRED');

  const testNumber = await post(
    'send',
    'admin-session',
    'admin-csrf',
    { phoneNumber: '9123456789' }
  );
  assert.equal(testNumber.status, 200);
  assert.deepEqual(sentNumbers, ['9123456789']);

  const unconfirmedResponse = await post(
    'send',
    'admin-session',
    'admin-csrf',
    { phoneNumber: '9123456788' }
  );
  assert.equal(unconfirmedResponse.status, 200);
  assert.deepEqual(await unconfirmedResponse.json(), {
    success: false,
    message: 'DLT PROVIDER did not confirm delivery.',
    deliveryStatus: 'unconfirmed',
  });

  const verifyResponse = await post(
    'verify',
    'admin-session',
    'admin-csrf',
    { phoneNumber: '9123456789', code: '123456' }
  );
  assert.equal(verifyResponse.status, 200);
  assert.deepEqual(verifiedNumbers, ['9123456789']);
});
