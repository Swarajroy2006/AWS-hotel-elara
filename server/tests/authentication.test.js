import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.DATA_STORE = 'memory';
process.env.CLIENT_ORIGINS = 'http://localhost:5173';
process.env.AUTH_HMAC_SECRET = 'test-auth-hmac-secret-0123456789abcdef';
process.env.ADMIN_BOOTSTRAP_TOKEN = 'test-admin-bootstrap-token-0123456789';
process.env.INDIAHOST_OTP_USERNAME = 'otp-test@example.test';
process.env.INDIAHOST_OTP_KEY = 'test-api-key';

const { createApp } = await import('../src/app.js');
const { createAuthService } = await import('../src/services/auth-service.js');
const { hashPassword, validatePassword, verifyPassword } = await import('../src/services/password-service.js');
const { MemoryRepository } = await import('../src/repositories/memory-repository.js');
const { createIndiaHostProvider, createSmsAdapter } = await import('../src/services/sms-service.js');
const { AppError } = await import('../src/utils/app-error.js');
const { fetchWithDiagnostics: fetch, startTestServer } = await import('./server-harness.js');

const validPassword = 'StrongPassword1!';
let nextUser = 1;

function indiaHostResponse(body, {
  status = 200,
  contentType = 'text/plain; charset=utf-8',
  ok = status >= 200 && status < 300,
} = {}) {
  return {
    ok,
    status,
    headers: { get: () => contentType },
    url: 'https://otp.indiahost.org/send_otp.php',
    text: async () => body,
  };
}

function fixture() {
  const deliveries = { email: [], sms: [] };
  const service = createAuthService({
    emailSender: async (message) => {
      deliveries.email.push(message);
      return { messageId: `test-${deliveries.email.length}` };
    },
    smsSender: {
      async sendOtp(message) {
        deliveries.sms.push(message);
        return { reference: `test-${deliveries.sms.length}` };
      },
    },
  });
  return { repository: new MemoryRepository(), service, deliveries };
}

function registration(overrides = {}) {
  const id = nextUser++;
  return {
    firstName: 'Elara',
    lastName: `Guest${id}`,
    email: `guest${id}@example.test`,
    phoneNumber: `98765432${String(id).padStart(2, '0')}`,
    password: validPassword,
    ...overrides,
  };
}

async function createVerifiedUser({ repository, service, deliveries }, input = registration()) {
  await service.register(repository, input);
  const emailCode = deliveries.email.at(-1).code;
  await service.verifyEmail(repository, { email: input.email, code: emailCode });
  const phoneCode = deliveries.sms.at(-1)?.code;
  if (input.phoneNumber && phoneCode) {
    await service.verifyPhone(repository, { email: input.email, code: phoneCode });
  }
  return repository.getUserByEmail(input.email.toLowerCase());
}

async function createApi(context, services = fixture()) {
  const app = createApp({
    repository: services.repository,
    authService: services.service,
  });
  const { baseUrl } = await startTestServer(context, app);
  return { baseUrl: `${baseUrl}/api`, ...services };
}

function requestOptions(method, body, extraHeaders = {}) {
  return {
    method,
    headers: {
      origin: 'http://localhost:5173',
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...extraHeaders,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
}

test('Argon2id hashes passwords and verifies them without storing plaintext', async () => {
  const encoded = await hashPassword(validPassword);
  assert.match(encoded, /^\$argon2id\$/);
  assert.notEqual(encoded, validPassword);
  assert.equal(await verifyPassword(encoded, validPassword), true);
  assert.equal(await verifyPassword(encoded, 'IncorrectPassword1!'), false);
  assert.equal(await verifyPassword(null, validPassword), false);
  assert.equal(validatePassword('short'), false);
});

test('guest registration sends email and mobile OTPs and consumes each code once', async () => {
  const state = fixture();
  const input = registration();
  await state.service.register(state.repository, input);
  const stored = await state.repository.getUserByEmail(input.email.toLowerCase());

  assert.equal(state.deliveries.email.length, 1);
  assert.equal(state.deliveries.sms.length, 1);
  const phoneChallenge = await state.repository.getOtpChallenge(
    stored.userId,
    'verify-phone',
    'sms'
  );
  assert.equal(phoneChallenge.providerReference, 'test-1');
  assert.notEqual(phoneChallenge.otpHash, state.deliveries.sms[0].code);
  assert.equal('encryptedOtp' in phoneChallenge, false);
  assert.equal(stored.role, 'GUEST');
  assert.equal(stored.emailVerified, false);
  assert.equal(stored.phoneVerified, false);
  assert.notEqual(stored.passwordHash, input.password);
  assert.equal(JSON.stringify(stored).includes(state.deliveries.email[0].code), false);
  await state.service.resendVerification(state.repository, { email: input.email, channel: 'email' });
  assert.equal(state.deliveries.email.length, 1);

  await state.service.verifyEmail(state.repository, {
    email: input.email,
    code: state.deliveries.email[0].code,
  });
  await assert.rejects(
    state.service.verifyEmail(state.repository, {
      email: input.email,
      code: state.deliveries.email[0].code,
    }),
    (error) => error.code === 'OTP_INVALID'
  );
  await state.service.verifyPhone(state.repository, {
    email: input.email,
    code: state.deliveries.sms[0].code,
  });
  await assert.rejects(
    state.service.verifyPhone(state.repository, {
      email: input.email,
      code: state.deliveries.sms[0].code,
    }),
    (error) => error.code === 'OTP_INVALID'
  );
});

test('failed email delivery removes the unsent challenge so the user can retry immediately', async () => {
  const repository = new MemoryRepository();
  const deliveries = [];
  let shouldFail = true;
  const service = createAuthService({
    emailSender: async (message) => {
      if (shouldFail) throw new AppError(503, 'Email delivery could not be confirmed.', 'EMAIL_DELIVERY_FAILED');
      deliveries.push(message);
      return { messageId: 'accepted-message' };
    },
    smsSender: { async sendOtp() { return { accepted: true, reference: 'sms-reference' }; } },
  });
  const input = registration();
  await assert.rejects(
    service.register(repository, input),
    (error) => error.code === 'EMAIL_DELIVERY_FAILED'
  );
  const user = await repository.getUserByEmail(input.email.toLowerCase());
  assert.equal(repository.otpChallenges.size, 0);

  const failedRetry = await service.resendVerification(repository, {
    email: input.email,
    channel: 'email',
  });
  assert.match(failedRetry.message, /If the account requires verification/i);
  assert.equal(deliveries.length, 0);

  shouldFail = false;
  const resendResult = await service.resendVerification(repository, {
    email: input.email,
    channel: 'email',
  });
  assert.ok(resendResult.resendAfterSeconds > 0);
  const challenge = repository.otpChallenges.get(`${user.userId}#verify-email#email`);
  assert.equal(challenge.providerReference, 'accepted-message');
  await service.verifyEmail(repository, { email: input.email, code: deliveries[0].code });
});

test('SES delivery failures remain generic for login OTP and discard the unsent challenge', async () => {
  const state = fixture();
  const user = await createVerifiedUser(state);
  const service = createAuthService({
    emailSender: async () => {
      throw new AppError(503, 'Email delivery could not be confirmed.', 'EMAIL_DELIVERY_FAILED');
    },
  });

  const result = await service.sendLoginOtp(state.repository, {
    channel: 'email',
    contact: user.email,
  });

  assert.match(result.message, /If the account is eligible/i);
  assert.equal(
    await state.repository.getOtpChallenge(user.userId, 'login-otp', 'email'),
    null
  );
});

test('login OTP logs delivery outcomes without logging contact details', async () => {
  const state = fixture();
  const user = await createVerifiedUser(state);
  const events = [];
  const originalInfo = console.info;
  console.info = (...args) => events.push(args);
  try {
    await state.service.sendLoginOtp(state.repository, {
      channel: 'email',
      contact: user.email,
    });
    await assert.rejects(
      state.service.sendLoginOtp(state.repository, {
        channel: 'email',
        contact: 'unknown@example.test',
      }),
      (error) => error.code === 'ACCOUNT_NOT_FOUND'
    );
  } finally {
    console.info = originalInfo;
  }

  const eventOutput = JSON.stringify(events);
  assert.ok(events.length > 0);
  assert.equal(eventOutput.includes(user.email), false);
  assert.equal(eventOutput.includes('unknown@example.test'), false);
});

test('optional email delivery failure does not block mobile-first registration', async () => {
  const repository = new MemoryRepository();
  const service = createAuthService({
    emailSender: async () => {
      throw new AppError(503, 'SMTP configuration is incomplete.', 'EMAIL_CONFIGURATION_ERROR');
    },
    smsSender: {
      async sendOtp() {
        return { reference: 'accepted-mobile-otp' };
      },
    },
  });

  const result = await service.register(repository, registration({
    primaryChannel: 'sms',
  }));

  assert.equal(result.deliveryStatus, 'accepted');
  assert.equal(result.mobileDelivery, 'accepted');
});

test('mobile provider failure is reported as pending without blocking email verification', async () => {
  const repository = new MemoryRepository();
  let emailCode;
  let smsCalls = 0;
  const service = createAuthService({
    emailSender: async ({ code }) => {
      emailCode = code;
      return { messageId: 'email-accepted' };
    },
    smsSender: {
      async sendOtp() {
        smsCalls += 1;
        throw new AppError(503, 'Provider unavailable.', 'SMS_DELIVERY_FAILED');
      },
    },
  });
  const input = registration();
  const result = await service.register(repository, input);
  const user = await repository.getUserByEmail(input.email.toLowerCase());

  assert.equal(result.mobileDelivery, 'pending');
  assert.equal(smsCalls, 1);
  assert.equal(repository.otpChallenges.has(`${user.userId}#verify-phone#sms`), false);
  await service.verifyEmail(repository, { email: input.email, code: emailCode });
});

test('uncertain mobile delivery keeps the challenge available for verification', async () => {
  const repository = new MemoryRepository();
  let smsCode;
  const service = createAuthService({
    emailSender: async () => ({ messageId: 'email-accepted' }),
    smsSender: {
      async sendOtp({ code }) {
        smsCode = code;
        throw new AppError(503, 'Provider response was incomplete.', 'SMS_DELIVERY_UNCONFIRMED');
      },
    },
  });
  const input = registration();
  await service.register(repository, input);
  const user = await repository.getUserByEmail(input.email.toLowerCase());

  assert.ok(repository.otpChallenges.has(`${user.userId}#verify-phone#sms`));
  await service.verifyPhone(repository, { email: input.email, code: smsCode });
});

test('registration rejects duplicate normalized email addresses and mobile numbers', async () => {
  const state = fixture();
  const original = registration({ email: ' Guest@Example.test ', phoneNumber: '+919876543210' });
  await state.service.register(state.repository, original);

  await assert.rejects(
    state.service.register(state.repository, registration({
      email: 'guest@example.test',
      phoneNumber: '+919876543211',
    })),
    (error) => error.code === 'EMAIL_ALREADY_REGISTERED'
  );
  await assert.rejects(
    state.service.register(state.repository, registration({
      email: 'other@example.test',
      phoneNumber: '9876543210',
    })),
    (error) => error.code === 'PHONE_ALREADY_REGISTERED'
  );
});

test('mobile-first registration verifies the primary phone and supports password login without an email', async () => {
  const state = fixture();
  const input = registration({
    email: undefined,
    phoneNumber: '+919876543210',
    primaryChannel: 'sms',
  });
  await state.service.register(state.repository, input);
  const user = await state.repository.getUserByPhone(input.phoneNumber);

  assert.equal(user.email, null);
  assert.equal(user.primaryChannel, 'sms');
  assert.equal(user.accountStatus, 'PENDING_VERIFICATION');
  assert.equal(state.deliveries.sms.length, 1);
  await state.service.verifyRegistration(state.repository, {
    channel: 'sms',
    contact: input.phoneNumber,
    code: state.deliveries.sms[0].code,
  });

  const verified = await state.repository.getUserByPhone(input.phoneNumber);
  assert.equal(verified.accountStatus, 'ACTIVE');
  assert.equal(verified.phoneVerified, true);
  const session = await state.service.login(state.repository, {
    identifier: input.phoneNumber,
    password: validPassword,
  });
  assert.equal(session.user.userId, user.userId);
});

test('email and mobile OTP login issue single-use challenges and create regular sessions', async () => {
  const state = fixture();
  const user = await createVerifiedUser(state);

  for (const [channel, contact] of [
    ['email', user.email],
    ['sms', user.phoneNumber],
  ]) {
    await state.service.sendLoginOtp(state.repository, { channel, contact });
    const code = state.deliveries[channel === 'email' ? 'email' : 'sms'].at(-1).code;
    const session = await state.service.verifyLoginOtp(
      state.repository,
      { channel, contact, code }
    );
    assert.equal(session.user.userId, user.userId);
    assert.equal(session.role, 'GUEST');
    await assert.rejects(
      state.service.verifyLoginOtp(state.repository, { channel, contact, code }),
      (error) => error.code === 'OTP_INVALID'
    );
  }
});

test('login identifies unknown email and mobile contacts so guests can register', async () => {
  const state = fixture();

  for (const [channel, contact] of [
    ['email', 'unknown@example.test'],
    ['sms', '+919876543210'],
  ]) {
    await assert.rejects(
      state.service.sendLoginOtp(state.repository, { channel, contact }),
      (error) => error.code === 'ACCOUNT_NOT_FOUND'
        && /No account found/i.test(error.message)
    );
  }

  for (const identifier of ['unknown@example.test', '+919876543210']) {
    await assert.rejects(
      state.service.login(state.repository, { identifier, password: validPassword }),
      (error) => error.code === 'ACCOUNT_NOT_FOUND'
        && /No account found/i.test(error.message)
    );
  }
});

test('a phone-only account can add an email after password reauthentication and OTP verification', async () => {
  const state = fixture();
  const input = registration({
    email: undefined,
    phoneNumber: '+919876543210',
    primaryChannel: 'sms',
  });
  await state.service.register(state.repository, input);
  await state.service.verifyRegistration(state.repository, {
    channel: 'sms',
    contact: input.phoneNumber,
    code: state.deliveries.sms[0].code,
  });
  const user = await state.repository.getUserByPhone(input.phoneNumber);

  await assert.rejects(
    state.service.requestEmailChange(state.repository, user, 'new@example.test', 'WrongPassword1!'),
    (error) => error.code === 'INVALID_CREDENTIALS'
  );
  await state.service.requestEmailChange(
    state.repository,
    user,
    'new@example.test',
    validPassword
  );
  const code = state.deliveries.email.at(-1).code;
  const updated = await state.service.verifyEmailChange(state.repository, user, code);

  assert.equal(updated.email, 'new@example.test');
  assert.equal(updated.emailVerified, true);
  assert.equal(updated.phoneVerified, true);
  assert.equal((await state.repository.getUserByEmail('new@example.test')).userId, user.userId);
});

test('a failed mobile change OTP preserves the current number and its ownership', async () => {
  const state = fixture();
  const user = await createVerifiedUser(
    state,
    registration({ phoneNumber: '+919876543210' })
  );
  const previousPhone = user.phoneNumber;
  const nextPhone = previousPhone === '+919876543211'
    ? '+919876543212'
    : '+919876543211';
  await state.service.requestPhoneChange(
    state.repository,
    user,
    nextPhone,
    validPassword
  );

  await assert.rejects(
    state.service.verifyPhoneChange(state.repository, user, '000000'),
    (error) => error.code === 'OTP_INVALID'
  );
  assert.equal((await state.repository.getUserByPhone(previousPhone)).userId, user.userId);
  assert.equal(await state.repository.getUserByPhone(nextPhone), null);

  const updated = await state.service.verifyPhoneChange(
    state.repository,
    user,
    state.deliveries.sms.at(-1).code
  );
  assert.equal(updated.phoneNumber, nextPhone);
  assert.equal(await state.repository.getUserByPhone(previousPhone), null);
  assert.equal((await state.repository.getUserByPhone(nextPhone)).userId, user.userId);
});

test('phone-only accounts can recover passwords through a verified mobile OTP', async () => {
  const state = fixture();
  const input = registration({
    email: undefined,
    phoneNumber: '+919876543210',
    primaryChannel: 'sms',
  });
  await state.service.register(state.repository, input);
  await state.service.verifyRegistration(state.repository, {
    channel: 'sms',
    contact: input.phoneNumber,
    code: state.deliveries.sms[0].code,
  });
  const _user = await state.repository.getUserByPhone(input.phoneNumber);
  const session = await state.service.login(state.repository, {
    identifier: input.phoneNumber,
    password: validPassword,
  });

  const response = await state.service.startPasswordReset(state.repository, {
    channel: 'sms',
    contact: input.phoneNumber,
  });
  assert.equal(response.message, 'If the account can be recovered, instructions will be sent when the selected contact is available.');
  await state.service.finishPasswordReset(state.repository, {
    channel: 'sms',
    contact: input.phoneNumber,
    code: state.deliveries.sms.at(-1).code,
    newPassword: 'AnotherStrongPassword2!',
  });
  assert.equal((await state.service.getSession(state.repository, session.token)).authVersion, 0);
  const replacement = await state.service.login(state.repository, {
    identifier: input.phoneNumber,
    password: 'AnotherStrongPassword2!',
  });
  assert.equal(replacement.role, 'GUEST');
});

test('phone registration and OTP login routes set the standard authenticated session cookies', async (context) => {
  const state = fixture();
  const { baseUrl } = await createApi(context, state);
  const contact = '+919876543210';
  const registrationResponse = await fetch(`${baseUrl}/auth/register`, requestOptions('POST', {
    firstName: 'Elara',
    lastName: 'Guest',
    phoneNumber: contact,
    primaryChannel: 'sms',
    password: validPassword,
  }));
  assert.equal(registrationResponse.status, 201);

  const registrationCode = state.deliveries.sms.at(-1).code;
  const verificationResponse = await fetch(
    `${baseUrl}/auth/verify-registration`,
    requestOptions('POST', { channel: 'sms', contact, code: registrationCode })
  );
  assert.equal(verificationResponse.status, 200);

  const sendResponse = await fetch(
    `${baseUrl}/auth/login/send-otp`,
    requestOptions('POST', { channel: 'sms', contact })
  );
  assert.equal(sendResponse.status, 200);
  const loginCode = state.deliveries.sms.at(-1).code;
  const loginResponse = await fetch(
    `${baseUrl}/auth/login/verify-otp`,
    requestOptions('POST', { channel: 'sms', contact, code: loginCode })
  );
  assert.equal(loginResponse.status, 200);
  assert.match(loginResponse.headers.get('set-cookie'), /elara_session=/);
  assert.equal((await loginResponse.json()).profile.phoneNumber, contact);
});

test('email registration and OTP login routes verify the registered contact', async (context) => {
  const state = fixture();
  const { baseUrl } = await createApi(context, state);
  const contact = 'email-route@example.test';
  const registrationResponse = await fetch(`${baseUrl}/auth/register`, requestOptions('POST', {
    firstName: 'Elara',
    lastName: 'Guest',
    email: contact,
    primaryChannel: 'email',
    password: validPassword,
  }));
  assert.equal(registrationResponse.status, 201);

  const registrationCode = state.deliveries.email.at(-1).code;
  const verificationResponse = await fetch(
    `${baseUrl}/auth/verify-registration`,
    requestOptions('POST', { channel: 'email', contact, code: registrationCode })
  );
  assert.equal(verificationResponse.status, 200);
  assert.equal((await verificationResponse.json()).profile.emailVerified, true);

  const sendResponse = await fetch(
    `${baseUrl}/auth/login/send-otp`,
    requestOptions('POST', { channel: 'email', contact })
  );
  assert.equal(sendResponse.status, 200);
  const loginCode = state.deliveries.email.at(-1).code;
  const loginResponse = await fetch(
    `${baseUrl}/auth/login/verify-otp`,
    requestOptions('POST', { channel: 'email', contact, code: loginCode })
  );
  assert.equal(loginResponse.status, 200);
  assert.match(loginResponse.headers.get('set-cookie'), /elara_session=/);
  assert.equal((await loginResponse.json()).profile.email, contact);
});

test('OTP expiry and five-attempt brute-force limit are enforced', async () => {
  const expired = fixture();
  const expiredInput = registration();
  await expired.service.register(expired.repository, expiredInput);
  const expiredChallenge = expired.repository.otpChallenges.get(
    `${(await expired.repository.getUserByEmail(expiredInput.email)).userId}#verify-email#email`
  );
  expiredChallenge.expiresAtEpoch = Math.floor(Date.now() / 1000) - 1;
  await assert.rejects(
    expired.service.verifyEmail(expired.repository, { email: expiredInput.email, code: '123456' }),
    (error) => error.code === 'OTP_INVALID'
  );

  const attempts = fixture();
  const attemptsInput = registration();
  await attempts.service.register(attempts.repository, attemptsInput);
  for (let attempt = 1; attempt < 5; attempt += 1) {
    await assert.rejects(
      attempts.service.verifyEmail(attempts.repository, { email: attemptsInput.email, code: '000000' }),
      (error) => error.code === 'OTP_INVALID'
    );
  }
  await assert.rejects(
    attempts.service.verifyEmail(attempts.repository, { email: attemptsInput.email, code: '000000' }),
    (error) => error.code === 'OTP_ATTEMPTS_EXCEEDED'
  );
});

test('guest login is generic, admin login checks database role, and bootstrap is one-time', async () => {
  const state = fixture();
  const user = await createVerifiedUser(state);

  const guestSession = await state.service.login(state.repository, {
    email: user.email,
    password: validPassword,
  });
  assert.equal(guestSession.role, 'GUEST');
  assert.equal(guestSession.user.userId, user.userId);
  const storedSession = state.repository.sessions.get(
    createHash('sha256').update(guestSession.token).digest('hex')
  );
  assert.ok(storedSession);
  assert.equal('token' in storedSession, false);
  assert.equal('passwordHash' in guestSession.user, false);

  await state.service.login(
    state.repository,
    { email: user.email, password: validPassword },
    { priorToken: guestSession.token }
  );
  assert.ok(storedSession.revokedAt);

  await assert.rejects(
    state.service.login(state.repository, { email: user.email, password: 'WrongPassword1!' }),
    (error) => error.code === 'INVALID_CREDENTIALS'
  );
  await assert.rejects(
    state.service.login(state.repository, { email: user.email, password: validPassword }, { admin: true }),
    (error) => error.code === 'ADMIN_REQUIRED'
  );

  const admin = await state.service.bootstrapAdmin(state.repository, {
    email: user.email,
    token: process.env.ADMIN_BOOTSTRAP_TOKEN,
  });
  assert.equal(admin.role, 'ADMIN');
  await assert.rejects(
    state.service.bootstrapAdmin(state.repository, {
      email: user.email,
      token: process.env.ADMIN_BOOTSTRAP_TOKEN,
    }),
    (error) => error.code === 'ADMIN_BOOTSTRAP_CLOSED'
  );
  const adminSession = await state.service.login(
    state.repository,
    { email: user.email, password: validPassword },
    { admin: true }
  );
  assert.equal(adminSession.role, 'ADMIN');
});

test('session revocation and expiry invalidate authentication', async (context) => {
  const state = fixture();
  const user = await createVerifiedUser(state);
  const session = await state.service.login(state.repository, {
    email: user.email,
    password: validPassword,
  });
  const tokenHash = createHash('sha256').update(session.token).digest('hex');
  await state.service.revokeSession(state.repository, session.token);
  assert.ok((await state.service.getSession(state.repository, session.token)).revokedAt);

  const { baseUrl } = await createApi(context, state);
  const revokedResponse = await fetch(`${baseUrl}/auth/me`, {
    headers: { cookie: `elara_session=${session.token}` },
  });
  assert.equal(revokedResponse.status, 401);

  const nextSession = await state.service.login(state.repository, {
    email: user.email,
    password: validPassword,
  });
  const nextHash = createHash('sha256').update(nextSession.token).digest('hex');
  const record = state.repository.sessions.get(nextHash);
  record.expiresAtEpoch = Math.floor(Date.now() / 1000) - 1;
  const expiredResponse = await fetch(`${baseUrl}/auth/me`, {
    headers: { cookie: `elara_session=${nextSession.token}` },
  });
  assert.equal(expiredResponse.status, 401);
  assert.ok(state.repository.sessions.get(tokenHash).revokedAt);
});

test('a guest session cannot access an administrator API', async (context) => {
  const state = fixture();
  const user = await createVerifiedUser(state);
  const session = await state.service.login(state.repository, {
    email: user.email,
    password: validPassword,
  });
  const { baseUrl } = await createApi(context, state);
  const response = await fetch(`${baseUrl}/admin/dashboard`, {
    headers: { cookie: `elara_session=${session.token}` },
  });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'ADMIN_REQUIRED');
});

test('an administrator can promote another verified guest and the role change invalidates sessions', async (context) => {
  const state = fixture();
  const firstAdmin = await createVerifiedUser(state);
  await state.service.bootstrapAdmin(state.repository, {
    email: firstAdmin.email,
    token: process.env.ADMIN_BOOTSTRAP_TOKEN,
  });
  const guest = await createVerifiedUser(state);
  const adminSession = await state.service.login(
    state.repository,
    { email: firstAdmin.email, password: validPassword },
    { admin: true }
  );
  const guestSession = await state.service.login(state.repository, {    email: guest.email,
    password: validPassword,
  });
  const { baseUrl } = await createApi(context, state);
  const response = await fetch(`${baseUrl}/admin/users/${guest.userId}/role`, requestOptions(
    'PATCH',
    { role: 'ADMIN' },
    {
      cookie: `elara_session=${adminSession.token}; elara_csrf=${adminSession.csrfToken}`,
      'x-csrf-token': adminSession.csrfToken,
    }
  ));

  assert.equal(response.status, 200);
  assert.equal((await response.json()).profile.role, 'ADMIN');
  const invalidated = await fetch(`${baseUrl}/auth/me`, {
    headers: { cookie: `elara_session=${guestSession.token}` },
  });
  assert.equal(invalidated.status, 401);
  await assert.rejects(
    state.service.setUserRole(state.repository, firstAdmin.userId, firstAdmin.userId, 'GUEST'),
    (error) => error.code === 'SELF_ROLE_CHANGE_DENIED'
  );
});

test('state-changing authenticated requests require a valid session-bound CSRF token', async (context) => {
  const state = fixture();
  const user = await createVerifiedUser(state);
  const session = await state.service.login(state.repository, {
    email: user.email,
    password: validPassword,
  });
  const { baseUrl } = await createApi(context, state);
  const cookie = `elara_session=${session.token}; elara_csrf=${session.csrfToken}`;

  const rejected = await fetch(
    `${baseUrl}/auth/me`,
    requestOptions('PATCH', { firstName: 'Changed' }, { cookie })
  );
  assert.equal(rejected.status, 403);
  assert.equal((await rejected.json()).error.code, 'CSRF_INVALID');

  const untrustedOrigin = await fetch(
    `${baseUrl}/auth/me`,
    requestOptions('PATCH', { firstName: 'Changed' }, {
      origin: 'https://untrusted.example',
      cookie,
      'x-csrf-token': session.csrfToken,
    })
  );
  assert.equal(untrustedOrigin.status, 403);
  assert.equal((await untrustedOrigin.json()).error.code, 'CORS_ORIGIN_DENIED');

  const accepted = await fetch(
    `${baseUrl}/auth/me`,
    requestOptions('PATCH', { firstName: 'Changed' }, {
      cookie,
      'x-csrf-token': session.csrfToken,
    })
  );
  assert.equal(accepted.status, 200);
  assert.equal((await accepted.json()).profile.firstName, 'Changed');
});

test('password recovery uses a generic response and invalidates prior sessions', async (context) => {
  const state = fixture();
  const user = await createVerifiedUser(state);
  const session = await state.service.login(state.repository, {
    email: user.email,
    password: validPassword,
  });
  const { baseUrl } = await createApi(context, state);
  const unknown = await state.service.startPasswordReset(state.repository, 'missing@example.test');
  const known = await state.service.startPasswordReset(state.repository, user.email);
  assert.deepEqual(unknown, known);
  assert.ok(known.resendAfterSeconds > 0);

  const recoveryCode = state.deliveries.email.at(-1).code;
  await state.service.finishPasswordReset(state.repository, {
    email: user.email,
    code: recoveryCode,
    newPassword: 'AnotherStrongPassword2!',
  });
  assert.equal((await state.service.getSession(state.repository, session.token)).authVersion, 0);
  const invalidatedSession = await fetch(`${baseUrl}/auth/me`, {
    headers: { cookie: `elara_session=${session.token}` },
  });
  assert.equal(invalidatedSession.status, 401);
  await assert.rejects(
    state.service.finishPasswordReset(state.repository, {
      email: user.email,
      code: recoveryCode,
      newPassword: 'AnotherStrongPassword2!',
    }),
    (error) => error.code === 'OTP_INVALID'
  );
  const replacement = await state.service.login(state.repository, {
    email: user.email,
    password: 'AnotherStrongPassword2!',
  });
  assert.equal(replacement.role, 'GUEST');
});

test('SMS adapter requires provider-confirmed delivery and maps rate limiting', async () => {
  const adapter = createSmsAdapter({
    async sendOtp({ signal }) {
      assert.equal(signal instanceof AbortSignal, true);
      return { accepted: true, reference: 'provider-request-123' };
    },
  });
  assert.deepEqual(
    await adapter.sendOtp({ destination: '+919876543210', code: '123456', purpose: 'verify-phone' }),
    { reference: 'provider-request-123' }
  );

  const throttled = createSmsAdapter({
    async sendOtp() {
      const error = new Error('Rate limited');
      error.status = 429;
      throw error;
    },
  });
  await assert.rejects(
    throttled.sendOtp({ destination: '+919876543210', code: '123456', purpose: 'verify-phone' }),
    (error) => error.code === 'SMS_PROVIDER_RATE_LIMITED'
  );
});

test('IndiaHost provider sends encoded GET parameters over HTTPS and accepts provider success confirmations', async () => {
  let request;
  const provider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret/test+key=',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200, text: async () => ' SUCCESS\n' };
    },
  });
  const adapter = createSmsAdapter(provider);

  assert.deepEqual(
    await adapter.sendOtp({ destination: '+919876543210', code: '123456', purpose: 'verify-phone' }),
    {}
  );
  assert.equal(request.url.origin, 'https://otp.indiahost.org');
  assert.equal(request.url.pathname, '/send_otp.php');
  assert.equal(request.options.method, 'GET');
  assert.equal(request.options.body, undefined);
  assert.deepEqual(
    [...request.url.searchParams.keys()].sort(),
    ['key', 'mobile', 'otp', 'user']
  );
  assert.equal(request.url.searchParams.get('mobile'), '+919876543210');
  assert.match(request.url.search, /mobile=%2B919876543210/);
  assert.equal(request.url.searchParams.get('otp'), '123456');
  assert.match(request.url.search, /otp=123456/);
  assert.equal(Number.isInteger(Number(request.url.searchParams.get('otp'))), true);
  assert.equal(request.url.searchParams.get('user'), 'hotel@example.test');
  assert.match(request.url.search, /user=hotel%40example\.test/);
  assert.equal(request.url.searchParams.get('key'), 'secret/test+key=');
  assert.match(request.url.search, /key=secret%2Ftest%2Bkey%3D/);
  assert.equal(request.options.signal instanceof AbortSignal, true);

  const jsonResponseProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => '"SUCCESS"' }),
  });
  assert.deepEqual(
    await createSmsAdapter(jsonResponseProvider).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'verify-phone',
    }),
    {}
  );

  const deliveredProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => indiaHostResponse('OTP delivered'),
  });
  assert.deepEqual(
    await createSmsAdapter(deliveredProvider).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'verify-phone',
    }),
    {}
  );

  const jsonMessageProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ status: 'success' }),
    }),
  });
  assert.deepEqual(
    await createSmsAdapter(jsonMessageProvider).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'verify-phone',
    }),
    {}
  );

  const rejectedProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => 'LOW BALANCE' }),
  });
  await assert.rejects(
    createSmsAdapter(rejectedProvider).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'verify-phone',
    }),
    (error) => error.code === 'SMS_DELIVERY_FAILED' &&
      error.message === 'The DLT PROVIDER SMS balance is insufficient. Recharge the provider account.'
  );

  const invalidMobileProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => 'INVALID MOBILE' }),
  });
  await assert.rejects(
    createSmsAdapter(invalidMobileProvider).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'test',
    }),
    (error) => error.message === 'DLT PROVIDER rejected the mobile number. It expects +91 followed by 10 digits.'
  );

  const emptyResponseProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => indiaHostResponse(''),
  });
  await assert.rejects(
    createSmsAdapter(emptyResponseProvider).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'test',
    }),
    (error) => error.code === 'SMS_DELIVERY_UNCONFIRMED' &&
      error.message === 'DLT PROVIDER returned HTTP 200 without a body. Delivery could not be confirmed.'
  );

  const unrecognizedResponseProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => indiaHostResponse('queued for processing'),
  });
  await assert.rejects(
    createSmsAdapter(unrecognizedResponseProvider).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'test',
    }),
    (error) => error.code === 'SMS_DELIVERY_UNCONFIRMED' &&
      error.message === 'DLT PROVIDER returned HTTP 200 with an unrecognized response. Delivery could not be confirmed.'
  );

  const invalidKeyProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => indiaHostResponse('INVALID KEY'),
  });
  await assert.rejects(
    createSmsAdapter(invalidKeyProvider).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'test',
    }),
    (error) => error.message === 'DLT PROVIDER rejected the configured user or API key. Check the server-side DLT PROVIDER credentials.'
  );

  const missingParameterProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => indiaHostResponse('MISSING PARAM'),
  });
  await assert.rejects(
    createSmsAdapter(missingParameterProvider).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'test',
    }),
    (error) => error.message === 'DLT PROVIDER rejected the request because a required value is missing. Check the server configuration.'
  );
});

test('IndiaHost provider logs safe response diagnostics and handles HTTP and malformed JSON responses', async () => {
  const logs = [];
  const logger = {
    info: (event, details) => logs.push({ level: 'info', event, details }),
    warn: (event, details) => logs.push({ level: 'warn', event, details }),
  };
  const successProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => indiaHostResponse('SUCCESS'),
  });

  await createSmsAdapter(successProvider, { logger }).sendOtp({
    destination: '+919876543210',
    code: '123456',
    purpose: 'test',
  });
  assert.equal(logs[0].details.providerHostname, 'otp.indiahost.org');
  assert.equal(logs[0].details.httpStatus, 200);
  assert.equal(logs[0].details.responseContentType, 'text/plain; charset=utf-8');
  assert.equal(logs[0].details.responseBodyLength, 7);
  assert.equal(logs[0].details.providerCategory, 'success');
  assert.equal(Number.isInteger(logs[0].details.requestDurationMs), true);

  const malformedJsonProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => indiaHostResponse('{"status":', { contentType: 'application/json' }),
  });
  await assert.rejects(
    createSmsAdapter(malformedJsonProvider, { logger }).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'test',
    }),
    (error) => error.message === 'DLT PROVIDER returned malformed JSON. Check the provider response format.'
  );
  assert.equal(logs[1].details.providerCategory, 'malformed_response');
  assert.equal(logs[1].details.responseCategory, 'malformed_json');
  assert.equal(logs[1].details.responseContentType, 'application/json');

  const httpFailureProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => indiaHostResponse('Bad Gateway', { status: 502 }),
  });
  await assert.rejects(
    createSmsAdapter(httpFailureProvider, { logger }).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'test',
    }),
    (error) => error.message === 'DLT PROVIDER returned HTTP 502. Check provider status and endpoint.'
  );
  assert.equal(logs[2].details.providerCategory, 'http_failure');
  assert.equal(logs[2].details.httpStatus, 502);
  assert.equal(logs[2].details.responseBodyLength, 11);

  const falseSuccessProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => indiaHostResponse('SUCCESS', { status: 503 }),
  });
  await assert.rejects(
    createSmsAdapter(falseSuccessProvider, { logger }).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'test',
    }),
    (error) => error.message === 'DLT PROVIDER returned HTTP 503. Check provider status and endpoint.'
  );
  assert.equal(logs[3].details.providerCategory, 'http_failure');
  assert.equal(logs[3].details.responseCategory, 'success');

  const non200Provider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async () => indiaHostResponse('SUCCESS', { status: 201 }),
  });
  await assert.rejects(
    createSmsAdapter(non200Provider, { logger }).sendOtp({
      destination: '+919876543210',
      code: '123456',      purpose: 'test',
    }),
    (error) => error.message === 'DLT PROVIDER returned HTTP 201. Check provider status and endpoint.'
  );
  assert.equal(logs[4].details.providerCategory, 'http_failure');

  const serializedLogs = JSON.stringify(logs);
  for (const sensitiveValue of ['secret-test-key', '123456', '+919876543210', 'hotel@example.test']) {
    assert.equal(serializedLogs.includes(sensitiveValue), false);
  }
});

test('IndiaHost provider classifies DNS, TLS, network, and timeout failures without leaking causes', async () => {
  const cases = [
    { code: 'ENOTFOUND', category: 'dns_failure', message: 'Could not resolve the DLT PROVIDER hostname. Check the API URL and outbound DNS.' },
    { code: 'ERR_TLS_CERT_ALTNAME_INVALID', category: 'tls_failure', message: 'The TLS connection to DLT PROVIDER failed. Check the HTTPS endpoint and certificate trust.' },
    { code: 'ECONNRESET', category: 'network_failure', message: 'Could not establish an HTTPS connection to DLT PROVIDER. Check Vercel outbound connectivity and provider availability.' },
  ];

  for (const item of cases) {
    const logs = [];
    const cause = Object.assign(new Error('Sensitive low-level network details'), { code: item.code });
    const provider = createIndiaHostProvider({
      apiUrl: 'https://otp.indiahost.org/send_otp.php',
      username: 'hotel@example.test',
      key: 'secret-test-key',
      fetchImpl: async () => {
        throw new TypeError('fetch failed', { cause });
      },
    });

    await assert.rejects(
      createSmsAdapter(provider, {
        logger: { warn: (event, details) => logs.push({ event, details }) },
      }).sendOtp({
        destination: '+919876543210',
        code: '123456',
        purpose: 'test',
      }),
      (error) => error.message === item.message
    );
    assert.equal(logs[0].details.providerCategory, item.category);
    assert.equal(logs[0].details.networkErrorCategory, item.category);
    assert.equal(logs[0].details.httpStatus, null);
    assert.equal(JSON.stringify(logs).includes('Sensitive low-level network details'), false);
  }

  const timeoutLogs = [];
  const timeoutProvider = createIndiaHostProvider({
    apiUrl: 'https://otp.indiahost.org/send_otp.php',
    username: 'hotel@example.test',
    key: 'secret-test-key',
    fetchImpl: async (_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => {
        const error = new Error('aborted');
        error.name = 'AbortError';
        reject(error);
      }, { once: true });
    }),
  });
  await assert.rejects(
    createSmsAdapter(timeoutProvider, {
      timeoutSeconds: 0.01,
      logger: { warn: (event, details) => timeoutLogs.push({ event, details }) },
    }).sendOtp({
      destination: '+919876543210',
      code: '123456',
      purpose: 'test',
    }),
    (error) => error.code === 'SMS_DELIVERY_TIMEOUT'
  );
  assert.equal(timeoutLogs[0].details.providerCategory, 'timeout');
  assert.equal(timeoutLogs[0].details.networkErrorCategory, 'timeout');
  assert.equal(timeoutLogs[0].details.httpStatus, null);
});

test('legacy booking ownership remains queryable by the preserved user identifier', async () => {
  const repository = new MemoryRepository();
  repository.bookings.set('legacy-booking', {
    bookingId: 'legacy-booking',
    userSub: 'legacy-user-sub',
    createdAt: '2024-01-01T00:00:00.000Z',
  });
  const owned = await repository.listBookings({ userId: 'legacy-user-sub' });
  const unowned = await repository.listBookings({ userId: 'different-user' });
  assert.equal(owned.length, 1);
  assert.equal(unowned.length, 0);
});
