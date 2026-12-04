import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.DATA_STORE = 'memory';
process.env.AUTH_HMAC_SECRET = 'test-auth-hmac-secret-0123456789abcdef';

const { MemoryRepository } = await import('../src/repositories/memory-repository.js');
const { createTestOtpService } = await import('../src/services/otp-test-service.js');
const { createApp } = await import('../src/app.js');

function fixture() {
  let now = 1_800_000_000_000;
  const sentCodes = [];
  const codes = ['123456', '654321'];
  const service = createTestOtpService({
    clock: () => now,
    otpGenerator: () => codes.shift(),
    smsSender: {
      async sendOtp({ destination, code }) {
        sentCodes.push({ destination, code });
      },
    },
  });
  return {
    repository: new MemoryRepository({ seedRooms: false }),
    service,
    sentCodes,
    advance(seconds) {
      now += seconds * 1000;
    },
  };
}

test('test OTP can be resent after one minute, reuses the code before three minutes, then replaces it', async () => {
  const state = fixture();
  const phoneNumber = '9876543210';

  const first = await state.service.sendOtp(state.repository, phoneNumber);
  const phoneHash = state.repository.testOtpChallenges.keys().next().value;
  const original = await state.repository.getTestOtpChallenge(phoneHash);
  assert.equal(first.expiresAtEpoch - original.issuedAtEpoch, 300);
  assert.notEqual(original.otpHash, state.sentCodes[0].code);
  assert.notEqual(original.encryptedOtp, state.sentCodes[0].code);

  await assert.rejects(
    state.service.sendOtp(state.repository, phoneNumber),
    (error) => error.code === 'TEST_OTP_RESEND_COOLDOWN'
  );

  state.advance(60);
  const resend = await state.service.sendOtp(state.repository, phoneNumber);
  assert.equal(resend.reused, true);
  assert.equal(state.sentCodes[1].code, state.sentCodes[0].code);
  assert.equal(resend.expiresAtEpoch, first.expiresAtEpoch);

  state.advance(120);
  const replacement = await state.service.sendOtp(state.repository, phoneNumber);
  const current = await state.repository.getTestOtpChallenge(phoneHash);
  assert.equal(replacement.reused, false);
  assert.equal(state.sentCodes[2].code, '654321');
  assert.equal(replacement.expiresAtEpoch - replacement.reissueAfterEpoch, 120);
  assert.notEqual(current.otpHash, original.otpHash);
  assert.equal(current.expiresAtEpoch - current.issuedAtEpoch, 300);

  await assert.rejects(
    state.service.verifyOtp(state.repository, phoneNumber, '123456'),
    (error) => error.code === 'TEST_OTP_INVALID'
  );
  assert.deepEqual(
    await state.service.verifyOtp(state.repository, phoneNumber, '654321'),
    { verified: true, message: 'The mobile number was verified.' }
  );
  assert.equal((await state.repository.getTestOtpChallenge(phoneHash)).encryptedOtp, undefined);
});

test('test OTP expires after five minutes and limits verification attempts', async () => {
  const expired = fixture();
  await expired.service.sendOtp(expired.repository, '9876543210');
  expired.advance(300);
  await assert.rejects(
    expired.service.verifyOtp(expired.repository, '9876543210', '123456'),
    (error) => error.code === 'TEST_OTP_INVALID'
  );

  const attempts = fixture();
  await attempts.service.sendOtp(attempts.repository, '9876543210');
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await assert.rejects(
      attempts.service.verifyOtp(attempts.repository, '9876543210', '000000'),
      (error) => error.code === 'TEST_OTP_INVALID'
    );
  }
  await assert.rejects(
    attempts.service.verifyOtp(attempts.repository, '9876543210', '000000'),
    (error) => error.code === 'OTP_ATTEMPTS_EXCEEDED'
  );
});

test('an empty provider response keeps the test challenge usable but reports delivery as unconfirmed', async () => {
  let now = 1_800_000_000_000;
  const sentCodes = [];
  const repository = new MemoryRepository({ seedRooms: false });
  const service = createTestOtpService({
    clock: () => now,
    otpGenerator: () => '123456',
    smsSender: {
      async sendOtp({ code }) {
        sentCodes.push(code);
        throw Object.assign(new Error('Empty provider response'), {
          code: 'SMS_DELIVERY_UNCONFIRMED',
        });
      },
    },
  });

  const first = await service.sendOtp(repository, '9876543210');
  assert.equal(first.deliveryStatus, 'unconfirmed');
  assert.equal(first.reused, false);
  assert.match(first.message, /did not confirm delivery/);

  const phoneHash = repository.testOtpChallenges.keys().next().value;
  assert.ok(await repository.getTestOtpChallenge(phoneHash));

  now += 60_000;
  const resend = await service.sendOtp(repository, '9876543210');
  assert.equal(resend.deliveryStatus, 'unconfirmed');
  assert.equal(resend.reused, true);
  assert.deepEqual(sentCodes, ['123456', '123456']);
  assert.deepEqual(
    await service.verifyOtp(repository, '9876543210', '123456'),
    { verified: true, message: 'The mobile number was verified.' }
  );
});

test('definite provider failures still discard new test OTP challenges', async () => {
  const repository = new MemoryRepository({ seedRooms: false });
  const service = createTestOtpService({
    clock: () => 1_800_000_000_000,
    otpGenerator: () => '123456',
    smsSender: {
      async sendOtp() {
        throw Object.assign(new Error('Invalid credentials'), {
          code: 'SMS_DELIVERY_FAILED',
        });
      },
    },
  });

  await assert.rejects(service.sendOtp(repository, '9876543210'));
  assert.equal(repository.testOtpChallenges.size, 0);
});

test('test OTP API is unavailable outside development mode', async (context) => {
  const app = createApp({
    repository: new MemoryRepository({ seedRooms: false }),
    testOtpService: {
      async sendOtp() {
        assert.fail('The disabled test OTP service must not run.');
      },
    },
  });
  const server = app.listen(0);
  context.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once('listening', resolve));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/test-otp/send`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ phoneNumber: '9876543210' }),
  });
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, 'ROUTE_NOT_FOUND');
});
