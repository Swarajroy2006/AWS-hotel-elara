import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.DATA_STORE = 'memory';
process.env.AUTH_HMAC_SECRET = 'test-auth-hmac-secret-0123456789abcdef';

const { MemoryRepository } = await import('../src/repositories/memory-repository.js');
const { createTestEmailOtpService } = await import('../src/services/otp-test-service.js');

test('test email OTP is sent, rate-limited, and consumed after verification', async () => {
  let now = 1_800_000_000_000;
  const sentEmails = [];
  const codes = ['123456', '654321'];
  const repository = new MemoryRepository({ seedRooms: false });
  const service = createTestEmailOtpService({
    clock: () => now,
    otpGenerator: () => codes.shift(),
    emailSender: async (message) => sentEmails.push(message),
  });

  const first = await service.sendOtp(repository, 'Guest@Example.com');
  assert.match(first.message, /accepted by the SMTP server/);
  assert.deepEqual(sentEmails[0], { to: 'guest@example.com', code: '123456' });
  const challenge = repository.testOtpChallenges.values().next().value;
  assert.notEqual(challenge.otpHash, '123456');
  assert.notEqual(challenge.encryptedOtp, '123456');

  await assert.rejects(
    service.sendOtp(repository, 'guest@example.com'),
    (error) => error.code === 'TEST_OTP_RESEND_COOLDOWN'
  );
  await assert.rejects(
    service.verifyOtp(repository, 'guest@example.com', '000000'),
    (error) => error.code === 'TEST_EMAIL_OTP_INVALID'
  );

  now += 60_000;
  const resend = await service.sendOtp(repository, 'guest@example.com');
  assert.equal(resend.reused, true);
  assert.deepEqual(sentEmails[1], sentEmails[0]);
  assert.deepEqual(
    await service.verifyOtp(repository, 'guest@example.com', '123456'),
    { verified: true, message: 'The email address was verified.' }
  );
  await assert.rejects(
    service.verifyOtp(repository, 'guest@example.com', '123456'),
    (error) => error.code === 'TEST_EMAIL_OTP_INVALID'
  );
});

test('failed SMTP delivery discards an unissued test email challenge', async () => {
  const repository = new MemoryRepository({ seedRooms: false });
  const service = createTestEmailOtpService({
    clock: () => 1_800_000_000_000,
    otpGenerator: () => '123456',
    emailSender: async () => {
      throw Object.assign(new Error('SMTP failed'), { code: 'EMAIL_DELIVERY_FAILED' });
    },
  });

  await assert.rejects(service.sendOtp(repository, 'guest@example.com'));
  assert.equal(repository.testOtpChallenges.size, 0);
});
