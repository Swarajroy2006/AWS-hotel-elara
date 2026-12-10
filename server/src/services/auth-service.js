import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';
import {
  sendAccountSecurityNotification,
  sendOtpEmail,
  sendPasswordResetConfirmation,
} from './email-service.js';
import { generateOtp, hashOtp, verifyOtpHash } from './otp-service.js';
import { hashPassword, validatePassword, verifyPassword } from './password-service.js';
import { smsAdapter } from './sms-service.js';
import { logger } from '../utils/logger.js';
import { metricsRegistry, recordOtpMetric } from '../observability/metrics.js';
import { triggerAlertSafely } from '../observability/alerts.js';

const genericRecoveryMessage =
  'If the account can be recovered, instructions will be sent when the selected contact is available.';
const genericResendMessage =
  'If the account requires verification, a code will be delivered when the channel is available.';
const deliveryFailureCodes = new Set([
  'EMAIL_DELIVERY_DISABLED',
  'EMAIL_DELIVERY_UNAVAILABLE',
  'EMAIL_CONFIGURATION_ERROR',
  'EMAIL_DELIVERY_FAILED',
  'SMTP_AUTHENTICATION_FAILED',
  'SMTP_CONNECTION_FAILED',
  'SMS_DELIVERY_UNCONFIRMED',
  'SMS_DELIVERY_PENDING',
  'SMS_DELIVERY_FAILED',
  'SMS_DELIVERY_TIMEOUT',
  'SMS_PROVIDER_RATE_LIMITED',
]);
// These responses do not prove that the SMS was not sent. Keep the challenge
// usable so a code that arrived late (or despite an incomplete provider
// response) can still be verified.
const uncertainSmsDeliveryCodes = new Set([
  'SMS_DELIVERY_UNCONFIRMED',
  'SMS_DELIVERY_PENDING',
  'SMS_DELIVERY_TIMEOUT',
]);

function nowValues() {
  const nowEpoch = Math.floor(Date.now() / 1000);
  return { nowEpoch, now: new Date(nowEpoch * 1000).toISOString() };
}

function assertAuthHmacConfigured() {
  if (Buffer.byteLength(environment.auth.hmacSecret) < 32) {
    throw new AppError(503, 'Authentication security is not configured.', 'AUTH_NOT_CONFIGURED');
  }
}

export function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

export function normalizePhone(phoneNumber) {
  const compact = phoneNumber.trim().replace(/[\s().-]/g, '');
  const international = compact.startsWith('00') ? `+${compact.slice(2)}` : compact;
  const normalized = /^\d{10}$/.test(international) ? `+91${international}` : international;
  if (!/^\+91[6-9]\d{9}$/.test(normalized)) {
    throw new AppError(400, 'Enter a valid Indian mobile number including its country code.', 'INVALID_PHONE');
  }
  return normalized;
}

export function safeUser(user, { profilePhotoUrl } = {}) {
  if (!user) return null;
  return {
    userId: user.userId,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email || '',
    phoneNumber: user.phoneNumber || '',
    role: user.role,
    emailVerified: Boolean(user.emailVerified),
    phoneVerified: Boolean(user.phoneVerified),
    accountStatus: user.accountStatus,
    ...(profilePhotoUrl !== undefined ? { profilePhotoUrl } : {}),
  };
}

function statusAfterVerification(user, emailVerified, phoneVerified) {
  if (['DISABLED', 'SUSPENDED', 'PASSWORD_RESET_REQUIRED'].includes(user.accountStatus)) {
    return user.accountStatus;
  }
  const primaryVerified = user.primaryChannel === 'sms' ? phoneVerified : emailVerified;
  return primaryVerified && (!environment.auth.requireMobileVerification || phoneVerified)
    ? 'ACTIVE'
    : 'PENDING_VERIFICATION';
}

function contactChannelForIdentifier(identifier) {
  return identifier.includes('@') ? 'email' : 'sms';
}

function isContactVerified(user, channel) {
  return channel === 'email' ? Boolean(user.email && user.emailVerified) : Boolean(user.phoneNumber && user.phoneVerified);
}

function resendCooldownSeconds(channel) {
  return channel === 'email'
    ? environment.email.otpResendCooldownSeconds
    : environment.auth.otpResendCooldownSeconds;
}

function secureTokenEqual(expected, supplied) {
  const expectedBuffer = Buffer.from(expected || '');
  const suppliedBuffer = Buffer.from(supplied || '');
  return expectedBuffer.length >= 32 &&
    expectedBuffer.length === suppliedBuffer.length &&
    timingSafeEqual(expectedBuffer, suppliedBuffer);
}

function createTokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function createChallenge({ user, purpose, channel, destination, code, metadata = {} }) {
  const { nowEpoch, now } = nowValues();
  const challengeId = randomUUID();
  const ttlSeconds = channel === 'email'
    ? environment.email.otpExpirySeconds
    : environment.auth.otpTtlSeconds;
  return {
    challenge: {
      challengeId,
      userId: user.userId,
      destination,
      purpose,
      channel,
      otpHash: hashOtp({
        challengeId,
        userId: user.userId,
        purpose,
        channel,
        destination,
        otp: code,
      }),
      expiresAt: new Date((nowEpoch + ttlSeconds) * 1000).toISOString(),
      expiresAtEpoch: nowEpoch + ttlSeconds,
      attempts: 0,
      issuedAt: now,
      issuedAtEpoch: nowEpoch,
      createdAt: now,
      ...metadata,
    },
    nowEpoch,
  };
}

async function sendChallenge({
  repository,
  user,
  purpose,
  channel,
  destination,
  emailSender,
  smsSender,
  metadata,
}) {
  const code = generateOtp();
  const { challenge, nowEpoch } = createChallenge({
    user,
    purpose,
    channel,
    destination,
    code,
    metadata,
  });
  const cooldownSeconds = channel === 'email'
    ? environment.email.otpResendCooldownSeconds
    : environment.auth.otpResendCooldownSeconds;
  const cooldownCutoffEpoch = nowEpoch - cooldownSeconds;
  const provider = channel === 'email' ? environment.email.provider : 'indiahost';
  try {
    await repository.createOtpChallenge(challenge, cooldownCutoffEpoch);
  } catch (error) {
    if (error?.status === 429 || String(error?.code || '').includes('COOLDOWN')) {
      recordOtpMetric('otp_rate_limited_total', { channel, purpose, provider });
      recordOtpMetric('otp_requests_total', { channel, purpose, provider, outcome: 'rate_limited' });
    }
    throw error;
  }

  const deliveryStartedAt = process.hrtime.bigint();
  let delivery;
  try {
    if (channel === 'email') {
      delivery = await emailSender({
        to: destination,
        firstName: user.firstName,
        code,
        purpose,
      });
    } else {
      delivery = await smsSender.sendOtp({ destination, code, purpose });
    }
    const deliveryMs = Math.round((Number(process.hrtime.bigint() - deliveryStartedAt) / 1e6) * 100) / 100;
    recordOtpMetric('otp_requests_total', { channel, purpose, provider, outcome: 'accepted' });
    recordOtpMetric('otp_delivery_duration_ms', { channel, purpose, provider, outcome: 'accepted' }, deliveryMs);
  } catch (error) {
    const deliveryMs = Math.round((Number(process.hrtime.bigint() - deliveryStartedAt) / 1e6) * 100) / 100;
    const failureCategory = error?.providerCategory || error?.code || 'delivery_failed';
    const keepChallenge = channel === 'sms' && uncertainSmsDeliveryCodes.has(error.code);
    if (!keepChallenge) {
      await repository.discardOtpChallenge({
        userId: user.userId,
        purpose,
        channel,
        challengeId: challenge.challengeId,
      });
    }
    recordOtpMetric('otp_requests_total', { channel, purpose, provider, outcome: 'failed' });
    recordOtpMetric('otp_delivery_duration_ms', { channel, purpose, provider, outcome: 'failed' }, deliveryMs);
    recordOtpMetric('otp_delivery_failures_total', {
      channel,
      purpose,
      provider,
      failure_category: failureCategory,
    });
    const totalOtpFailures = metricsRegistry.getCounterTotal('otp_delivery_failures_total');
    if (totalOtpFailures >= environment.observability.otpFailureThreshold) {
      triggerAlertSafely({
        alertName: 'repeated_otp_delivery_failures',
        severity: 'warning',
        metricValue: totalOtpFailures,
        threshold: environment.observability.otpFailureThreshold,
        dedupeKey: `${channel}:${provider}`,
        remediationHint: `Check ${channel} provider (${provider}) status and credentials.`,
        metadata: { channel, provider, purpose, failureCategory },
      });
    }
    logger.warn('otp.delivery_failed', {
      channel,
      purpose,
      provider,
      name: error?.name,
      code: error?.code,
      failureCategory,
    });
    if (!(error instanceof AppError)) {
      throw new AppError(
        503,
        channel === 'email' ? 'Email delivery could not be completed.' : 'Mobile delivery could not be completed.',
        channel === 'email' ? 'EMAIL_DELIVERY_UNAVAILABLE' : 'SMS_DELIVERY_FAILED'
      );
    }
    throw error;
  }

  logger.info('otp.delivery_accepted', { channel, purpose, provider });

  const reference = delivery?.reference || delivery?.messageId;
  if (reference) {
    try {
      await repository.recordOtpDeliveryReference({
        userId: user.userId,
        purpose,
        channel,
        challengeId: challenge.challengeId,
        reference,
      });
    } catch (error) {
      await repository.discardOtpChallenge({
        userId: user.userId,
        purpose,
        channel,
        challengeId: challenge.challengeId,
      });
      throw error;
    }
  }
  return challenge;
}

async function checkAndConsumeOtp(repository, {
  user,
  purpose,
  channel,
  code,
  updates,
  incrementAuthVersion = false,
}) {
  const challenge = await repository.getOtpChallenge(user.userId, purpose, channel);
  const { nowEpoch } = nowValues();
  const maxAttempts = channel === 'email'
    ? environment.email.otpMaxAttempts
    : environment.auth.otpMaxAttempts;
  if (
    !challenge ||
    challenge.expiresAtEpoch <= nowEpoch ||
    challenge.attempts >= maxAttempts ||
    challenge.consumedAt
  ) {
    if (challenge && challenge.expiresAtEpoch <= nowEpoch) {
      recordOtpMetric('otp_expired_total', { channel, purpose });
      recordOtpMetric('otp_verification_failure_total', { channel, purpose, failure_category: 'expired' });
    } else if (challenge && challenge.attempts >= maxAttempts) {
      recordOtpMetric('otp_rate_limited_total', { channel, purpose });
      recordOtpMetric('otp_verification_failure_total', { channel, purpose, failure_category: 'attempts_exceeded' });
    } else {
      recordOtpMetric('otp_verification_failure_total', { channel, purpose, failure_category: 'invalid_or_missing' });
    }
    throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
  }

  const valid = verifyOtpHash(challenge.otpHash, {
    challengeId: challenge.challengeId,
    userId: user.userId,
    purpose,
    channel,
    destination: challenge.destination,
    otp: code,
  });
  if (!valid) {
    const updated = await repository.incrementOtpAttempts({
      userId: user.userId,
      purpose,
      channel,
      challengeId: challenge.challengeId,
      nowEpoch,
      maxAttempts,
    });
    if (updated.attempts >= maxAttempts) {
      recordOtpMetric('otp_rate_limited_total', { channel, purpose });
      recordOtpMetric('otp_verification_failure_total', { channel, purpose, failure_category: 'attempts_exceeded' });
      throw new AppError(429, 'Too many verification attempts. Request a new code.', 'OTP_ATTEMPTS_EXCEEDED');
    }
    recordOtpMetric('otp_verification_failure_total', { channel, purpose, failure_category: 'code_mismatch' });
    throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
  }

  recordOtpMetric('otp_verification_success_total', { channel, purpose });

  const storedHash = hashOtp({
    challengeId: challenge.challengeId,
    userId: user.userId,
    purpose,
    channel,
    destination: challenge.destination,
    otp: code,
  });
  const changeType = purpose === 'change-email' ? 'email' : purpose === 'change-phone' ? 'phone' : null;
  if (changeType) {
    const isEmail = changeType === 'email';
    return repository.consumeContactChange({
      userId: user.userId,
      purpose,
      channel,
      challengeId: challenge.challengeId,
      otpHash: storedHash,
      nowEpoch,
      maxAttempts,
      contactType: changeType,
      value: isEmail ? challenge.pendingEmail : challenge.pendingPhoneNumber,
      normalizedValue: isEmail ? challenge.normalizedEmail : challenge.normalizedPhoneNumber,
      accountStatus: statusAfterVerification(user, Boolean(user.emailVerified) || isEmail, Boolean(user.phoneVerified) || !isEmail),
    });
  }
  return repository.consumeOtpChallenge({
    userId: user.userId,
    purpose,
    channel,
    challengeId: challenge.challengeId,
    otpHash: storedHash,
    nowEpoch,
    maxAttempts,
    updates,
    incrementAuthVersion,
  });
}

async function makeSession(repository, user, userAgent = '') {
  const token = randomBytes(32).toString('base64url');
  const csrfToken = randomBytes(32).toString('base64url');
  const tokenHash = createTokenHash(token);
  const { nowEpoch, now } = nowValues();
  const expiresAtEpoch = nowEpoch + environment.auth.sessionTtlSeconds;
  const session = {
    sessionId: randomUUID(),
    userId: user.userId,
    tokenHash,
    csrfHash: createTokenHash(csrfToken),
    createdAt: now,
    expiresAt: new Date(expiresAtEpoch * 1000).toISOString(),
    expiresAtEpoch,
    lastActivityAt: now,
    userAgent: String(userAgent).slice(0, 256),
    authVersion: user.authVersion || 0,
  };
  await repository.createSession(session);
  return { token, csrfToken, expiresAt: session.expiresAt, user: safeUser(user) };
}

export function createAuthService({
  emailSender = sendOtpEmail,
  smsSender = smsAdapter,
} = {}) {
  async function register(repository, input) {
    assertAuthHmacConfigured();
    if (!validatePassword(input.password)) {
      throw new AppError(
        400,
        'Use at most 128 characters with at least three character types: lowercase, uppercase, number, or symbol.',
        'PASSWORD_POLICY'
      );
    }
    const primaryChannel = input.primaryChannel || (input.email ? 'email' : 'sms');
    const normalizedEmail = input.email ? normalizeEmail(input.email) : null;
    const normalizedPhoneNumber = input.phoneNumber ? normalizePhone(input.phoneNumber) : null;
    const passwordHash = await hashPassword(input.password);
    const now = new Date().toISOString();
    const user = {
      userId: randomUUID(),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: normalizedEmail,
      normalizedEmail,
      phoneNumber: normalizedPhoneNumber || '',
      normalizedPhoneNumber,
      primaryChannel,
      passwordHash,
      role: 'GUEST',
      emailVerified: false,
      phoneVerified: false,
      accountStatus: 'PENDING_VERIFICATION',
      authVersion: 0,
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    };
    await repository.createUser(user);
    let mobileDelivery = 'disabled';
    let deliveryStatus = 'accepted';
    const primaryContact = primaryChannel === 'email' ? normalizedEmail : normalizedPhoneNumber;
    const primaryDelivery = async () => sendChallenge({
      repository,
      user,
      purpose: primaryChannel === 'email' ? 'verify-email' : 'verify-phone',
      channel: primaryChannel,
      destination: primaryContact,
      emailSender,
      smsSender,
    });

    if (primaryChannel === 'email') {
      await primaryDelivery();
    } else if (environment.sms.enabled) {
      try {
        await primaryDelivery();
        mobileDelivery = 'accepted';
      } catch (error) {
        if (!deliveryFailureCodes.has(error.code)) throw error;
        mobileDelivery = 'pending';
        deliveryStatus = 'pending';
      }
    } else {
      mobileDelivery = 'pending';
      deliveryStatus = 'pending';
    }

    const secondaryChannel = primaryChannel === 'email' ? 'sms' : 'email';
    const secondaryContact = secondaryChannel === 'email' ? normalizedEmail : normalizedPhoneNumber;
    if (
      secondaryContact &&
      ((secondaryChannel === 'email' && environment.email.enabled) ||
        (secondaryChannel === 'sms' && environment.sms.enabled))
    ) {
      try {
        await sendChallenge({
          repository,
          user,
          purpose: secondaryChannel === 'email' ? 'verify-email' : 'verify-phone',
          channel: secondaryChannel,
          destination: secondaryContact,
          emailSender,
          smsSender,
        });
        if (secondaryChannel === 'sms') mobileDelivery = 'accepted';
      } catch (error) {
        if (!deliveryFailureCodes.has(error.code) && error.code !== 'OTP_RESEND_COOLDOWN') throw error;
        if (secondaryChannel === 'sms') mobileDelivery = 'pending';
      }
    }

    return {
      message: deliveryStatus === 'pending'
        ? 'Your account was created. Verification delivery is pending; request a new code when the provider is available.'
        : primaryChannel === 'email' && mobileDelivery === 'pending'
          ? 'Email verification was accepted for delivery. Mobile verification delivery is pending.'
          : `A verification code was accepted for delivery to your ${primaryChannel === 'email' ? 'email address' : 'mobile number'}.`,
      userId: user.userId,
      mobileDelivery,
      deliveryStatus,
      resendAfterSeconds: resendCooldownSeconds(primaryChannel),
    };
  }

  async function verifyRegistration(repository, { channel, contact, code }) {
    const user = channel === 'email'
      ? await repository.getUserByEmail(normalizeEmail(contact))
      : await repository.getUserByPhone(normalizePhone(contact));
    if (!user) throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
    return checkAndConsumeOtp(repository, {
      user,
      purpose: channel === 'email' ? 'verify-email' : 'verify-phone',
      channel,
      code,
      updates: {
        ...(channel === 'email' ? { emailVerified: true } : { phoneVerified: true }),
        accountStatus: statusAfterVerification(
          user,
          channel === 'email' || Boolean(user.emailVerified),
          channel === 'sms' || Boolean(user.phoneVerified)
        ),
      },
    }).then(safeUser);
  }

  async function verifyEmail(repository, { email, code }) {
    const user = await repository.getUserByEmail(normalizeEmail(email));
    if (!user) throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
    const emailVerified = true;
    const phoneVerified = Boolean(user.phoneVerified);
    return safeUser(await checkAndConsumeOtp(repository, {
      user,
      purpose: 'verify-email',
      channel: 'email',
      code,
      updates: {
        emailVerified,
        accountStatus: statusAfterVerification(user, emailVerified, phoneVerified),
      },
    }));
  }

  async function verifyPhone(repository, { email, phoneNumber, code }) {
    const user = email
      ? await repository.getUserByEmail(normalizeEmail(email))
      : await repository.getUserByPhone(normalizePhone(phoneNumber));
    if (!user) throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
    const phoneVerified = true;
    return safeUser(await checkAndConsumeOtp(repository, {
      user,
      purpose: 'verify-phone',
      channel: 'sms',
      code,
      updates: {
        phoneVerified,
        accountStatus: statusAfterVerification(user, Boolean(user.emailVerified), phoneVerified),
      },
    }));
  }

  async function requestPhoneChange(repository, user, phoneNumber, currentPassword) {
    await assertCurrentPassword(user, currentPassword);
    const normalizedPhoneNumber = normalizePhone(phoneNumber);
    if (normalizedPhoneNumber === user.normalizedPhoneNumber) {
      throw new AppError(400, 'Enter a different mobile number.', 'CONTACT_UNCHANGED');
    }
    const existing = await repository.getUserByPhone(normalizedPhoneNumber);
    if (existing && existing.userId !== user.userId) {
      throw new AppError(409, 'That phone number is already in use.', 'PHONE_ALREADY_REGISTERED');
    }
    await sendChallenge({
      repository,
      user,
      purpose: 'change-phone',
      channel: 'sms',
      destination: normalizedPhoneNumber,
      emailSender,
      smsSender,
      metadata: {
        pendingPhoneNumber: normalizedPhoneNumber,
        normalizedPhoneNumber,
      },
    });
    return {
      message: 'A verification code was accepted by the mobile delivery provider.',
      resendAfterSeconds: resendCooldownSeconds('sms'),
    };
  }

  async function verifyPhoneChange(repository, user, code) {
    const updatedUser = await checkAndConsumeOtp(repository, {
      user,
      purpose: 'change-phone',
      channel: 'sms',
      code,
    });
    await notifyContactChange(user, 'Your mobile number was changed');
    return safeUser(updatedUser);
  }

  async function requestEmailChange(repository, user, email, currentPassword) {
    await assertCurrentPassword(user, currentPassword);
    const normalizedEmail = normalizeEmail(email);
    if (normalizedEmail === user.normalizedEmail) {
      throw new AppError(400, 'Enter a different email address.', 'CONTACT_UNCHANGED');
    }
    const existing = await repository.getUserByEmail(normalizedEmail);
    if (existing && existing.userId !== user.userId) {
      throw new AppError(409, 'That email address is already in use.', 'EMAIL_ALREADY_REGISTERED');
    }
    await sendChallenge({
      repository,
      user,
      purpose: 'change-email',
      channel: 'email',
      destination: normalizedEmail,
      emailSender,
      smsSender,
      metadata: {
        pendingEmail: normalizedEmail,
        normalizedEmail,
      },
    });
    return {
      message: 'A verification code was accepted for delivery to the new email address.',
      resendAfterSeconds: resendCooldownSeconds('email'),
    };
  }

  async function verifyEmailChange(repository, user, code) {
    const updatedUser = await checkAndConsumeOtp(repository, {
      user,
      purpose: 'change-email',
      channel: 'email',
      code,
    });
    await notifyContactChange(user, 'Your email address was changed');
    return safeUser(updatedUser);
  }

  async function resendVerification(repository, {
    email,
    phoneNumber,
    contact,
    channel = 'email',
  }) {
    assertAuthHmacConfigured();
    const lookup = contact || (channel === 'email' ? email : phoneNumber || email);
    const user = channel === 'email'
      ? await repository.getUserByEmail(normalizeEmail(lookup))
      : (email && !contact && !phoneNumber
        ? await repository.getUserByEmail(normalizeEmail(email))
        : await repository.getUserByPhone(normalizePhone(lookup)));
    if (!user || (channel === 'email' && user.emailVerified) || (channel === 'sms' && user.phoneVerified)) {
      return { message: genericResendMessage, resendAfterSeconds: resendCooldownSeconds(channel) };
    }
    try {
      await sendChallenge({
        repository,
        user,
        purpose: channel === 'email' ? 'verify-email' : 'verify-phone',
        channel,
        destination: channel === 'email' ? user.email : user.normalizedPhoneNumber,
        emailSender,
        smsSender,
      });
    } catch (error) {
      if (error.code === 'OTP_RESEND_COOLDOWN' || deliveryFailureCodes.has(error.code)) {
        return { message: genericResendMessage, resendAfterSeconds: resendCooldownSeconds(channel) };
      }
      throw error;
    }
    return { message: genericResendMessage, resendAfterSeconds: resendCooldownSeconds(channel) };
  }

  async function login(
    repository,
    input,
    { admin = false, userAgent = '', priorToken = '' } = {}
  ) {
    const identifier = input.identifier || input.email;
    const channel = contactChannelForIdentifier(identifier);
    const user = channel === 'email'
      ? await repository.getUserByEmail(normalizeEmail(identifier))
      : await repository.getUserByPhone(normalizePhone(identifier));
    const { password } = input;
    const validPassword = await verifyPassword(user?.passwordHash, password);
    const nowEpoch = Math.floor(Date.now() / 1000);
    if (!admin && !user) {
      throw new AppError(
        404,
        'No account found for this email or mobile number. Create an account first.',
        'ACCOUNT_NOT_FOUND'
      );
    }
    if (!user || !validPassword) {
      if (user) {
        await repository.recordFailedLogin(user.userId, {
          maxAttempts: environment.auth.loginMaxAttempts,
          lockoutSeconds: environment.auth.loginLockoutSeconds,
          nowEpoch,
        });
      }
      throw new AppError(401, 'The account identifier or password is incorrect.', 'INVALID_CREDENTIALS');
    }
    if (user.lockedUntilEpoch > nowEpoch) {
      throw new AppError(401, 'The account identifier or password is incorrect.', 'INVALID_CREDENTIALS');
    }
    if (['DISABLED', 'SUSPENDED'].includes(user.accountStatus)) {
      throw new AppError(403, 'This account is disabled. Contact Hotel Elara support.', 'ACCOUNT_DISABLED');
    }
    if (user.accountStatus === 'PASSWORD_RESET_REQUIRED' || !user.passwordHash) {
      throw new AppError(403, 'Reset your password before signing in.', 'PASSWORD_RESET_REQUIRED');
    }
    if (user.accountStatus !== 'ACTIVE') {
      throw new AppError(403, 'Verify your account before signing in.', 'ACCOUNT_UNVERIFIED');
    }
    const primaryVerified = user.primaryChannel === 'sms'
      ? Boolean(user.phoneVerified)
      : Boolean(user.emailVerified);
    if (!primaryVerified || (environment.auth.requireMobileVerification && !user.phoneVerified)) {
      throw new AppError(403, 'Verify your account before signing in.', 'ACCOUNT_UNVERIFIED');
    }
    if (admin !== (user.role === 'ADMIN')) {
      throw new AppError(
        403,
        admin ? 'This account does not have administrator access.' : 'Use the administrator sign-in page for this account.',
        'ADMIN_REQUIRED'
      );
    }

    await repository.clearFailedLogin(user.userId);
    const updatedUser = await repository.updateUser(user.userId, { lastLoginAt: new Date().toISOString() });
    const session = await makeSession(repository, updatedUser, userAgent);
    if (priorToken) {
      await repository.revokeSession(createTokenHash(priorToken), new Date().toISOString());
    }
    return { ...session, role: updatedUser.role };
  }

  async function sendLoginOtp(repository, { channel, contact }) {
    assertAuthHmacConfigured();
    const normalizedContact = channel === 'email'
      ? normalizeEmail(contact)
      : normalizePhone(contact);
    const user = channel === 'email'
      ? await repository.getUserByEmail(normalizedContact)
      : await repository.getUserByPhone(normalizedContact);
    if (!user) {
      throw new AppError(
        404,
        'No account found for this email or mobile number. Create an account first.',
        'ACCOUNT_NOT_FOUND'
      );
    }
    const eligible = (
      user &&
      user.accountStatus === 'ACTIVE' &&
      isContactVerified(user, channel) &&
      (user.primaryChannel !== 'sms' || user.phoneVerified) &&
      (!environment.auth.requireMobileVerification || user.phoneVerified)
    );
    if (eligible) {
      try {
        await sendChallenge({
          repository,
          user,
          purpose: 'login-otp',
          channel,
          destination: normalizedContact,
          emailSender,
          smsSender,
        });
      } catch (error) {
        if (error.code !== 'OTP_RESEND_COOLDOWN' && !deliveryFailureCodes.has(error.code)) {
          throw error;
        }
      }
    } else {
      console.info('Login OTP request skipped.', {
        channel,
        purpose: 'login-otp',
        reason: 'account_not_eligible',
      });
    }
    return {
      message: 'If the account is eligible, a verification code will be sent to the registered contact.',
      resendAfterSeconds: resendCooldownSeconds(channel),
    };
  }

  async function verifyLoginOtp(
    repository,
    { channel, contact, code },
    { userAgent = '', priorToken = '' } = {}
  ) {
    const normalizedContact = channel === 'email'
      ? normalizeEmail(contact)
      : normalizePhone(contact);
    const user = channel === 'email'
      ? await repository.getUserByEmail(normalizedContact)
      : await repository.getUserByPhone(normalizedContact);
    if (
      !user ||
      user.accountStatus !== 'ACTIVE' ||
      !isContactVerified(user, channel) ||
      (user.primaryChannel === 'sms' && !user.phoneVerified) ||
      (environment.auth.requireMobileVerification && !user.phoneVerified)
    ) {
      throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
    }
    await checkAndConsumeOtp(repository, {
      user,
      purpose: 'login-otp',
      channel,
      code,
    });
    await repository.clearFailedLogin(user.userId);
    const updatedUser = await repository.updateUser(user.userId, {
      lastLoginAt: new Date().toISOString(),
    });
    const session = await makeSession(repository, updatedUser, userAgent);
    if (priorToken) {
      await repository.revokeSession(createTokenHash(priorToken), new Date().toISOString());
    }
    return { ...session, role: updatedUser.role };
  }

  async function assertCurrentPassword(user, currentPassword) {
    if (!await verifyPassword(user.passwordHash, currentPassword)) {
      throw new AppError(401, 'The current password is incorrect.', 'INVALID_CREDENTIALS');
    }
  }

  async function notifyContactChange(user, action) {
    if (!user.email) return;
    try {
      await sendAccountSecurityNotification({
        to: user.email,
        firstName: user.firstName,
        action,
      });
    } catch (error) {
      console.warn('Contact change notification could not be delivered.', {
        name: error.name,
        code: error.code,
      });
    }
  }

  async function getSession(repository, token) {
    if (!token) return null;
    return repository.getSession(createTokenHash(token));
  }

  async function revokeSession(repository, token) {
    if (!token) return;
    await repository.revokeSession(createTokenHash(token), new Date().toISOString());
  }

  async function rotateSession(repository, user, oldTokenHash, userAgent) {
    const session = await makeSession(repository, user, userAgent);
    await repository.revokeSession(oldTokenHash, new Date().toISOString());
    return session;
  }

  async function startPasswordReset(repository, input) {
    assertAuthHmacConfigured();
    const request = typeof input === 'string' ? { email: input } : input;
    const channel = request.channel || 'email';
    const contact = request.contact || request.email;
    const normalizedContact = channel === 'email'
      ? normalizeEmail(contact)
      : normalizePhone(contact);
    const user = channel === 'email'
      ? await repository.getUserByEmail(normalizedContact)
      : await repository.getUserByPhone(normalizedContact);
    if (
      user &&
      !['DISABLED', 'SUSPENDED'].includes(user.accountStatus) &&
      (channel === 'email' || isContactVerified(user, channel))
    ) {
      try {
        await sendChallenge({
          repository,
          user,
          purpose: 'password-reset',
          channel,
          destination: normalizedContact,
          emailSender,
          smsSender,
        });
      } catch (error) {
        if (error.code !== 'OTP_RESEND_COOLDOWN' && !deliveryFailureCodes.has(error.code)) {
          throw error;
        }
      }
    }
    return {
      message: genericRecoveryMessage,
      resendAfterSeconds: resendCooldownSeconds(channel),
    };
  }

  async function finishPasswordReset(repository, input) {
    const { code, newPassword } = input;
    if (!validatePassword(newPassword)) {
      throw new AppError(
        400,
        'Use at most 128 characters with at least three character types: lowercase, uppercase, number, or symbol.',
        'PASSWORD_POLICY'
      );
    }
    const channel = input.channel || 'email';
    const contact = input.contact || input.email;
    const normalizedContact = channel === 'email'
      ? normalizeEmail(contact)
      : normalizePhone(contact);
    const user = channel === 'email'
      ? await repository.getUserByEmail(normalizedContact)
      : await repository.getUserByPhone(normalizedContact);
    if (
      !user ||
      ['DISABLED', 'SUSPENDED'].includes(user.accountStatus) ||
      (channel === 'sms' && !isContactVerified(user, channel))
    ) {
      await verifyPassword(null, newPassword);
      throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
    }
    const passwordHash = await hashPassword(newPassword);
    const emailVerified = channel === 'email' || Boolean(user.emailVerified);
    const phoneVerified = channel === 'sms' || Boolean(user.phoneVerified);
    const accountStatus = statusAfterVerification(
      { ...user, accountStatus: user.accountStatus === 'PASSWORD_RESET_REQUIRED' ? 'PENDING_VERIFICATION' : user.accountStatus },
      emailVerified,
      phoneVerified
    );
    await checkAndConsumeOtp(repository, {
      user,
      purpose: 'password-reset',
      channel,
      code,
      updates: {
        passwordHash,
        emailVerified,
        phoneVerified,
        accountStatus,
        failedLoginAttempts: 0,
      },
      incrementAuthVersion: true,
    });
    if (user.email) {
      try {
        await sendPasswordResetConfirmation({
          to: user.email,
          firstName: user.firstName,
        });
      } catch (error) {
        console.warn('Password reset confirmation could not be delivered.', {
          name: error.name,
          code: error.code,
        });
      }
    }
    return { message: 'Password updated. You can now sign in.' };
  }

  async function updateProfile(repository, userId, fields) {
    if (fields.firstName === undefined && fields.lastName === undefined) {
      throw new AppError(400, 'Provide at least one profile field to update.', 'EMPTY_UPDATE');
    }
    const updates = {
      ...(fields.firstName !== undefined ? { firstName: fields.firstName.trim() } : {}),
      ...(fields.lastName !== undefined ? { lastName: fields.lastName.trim() } : {}),
      updatedAt: new Date().toISOString(),
    };
    return safeUser(await repository.updateUser(userId, updates));
  }

  async function changePassword(repository, user, { currentPassword, newPassword }) {
    if (!await verifyPassword(user.passwordHash, currentPassword)) {
      throw new AppError(401, 'The current password is incorrect.', 'INVALID_CREDENTIALS');
    }
    if (!validatePassword(newPassword)) {
      throw new AppError(
        400,
        'Use at most 128 characters with at least three character types: lowercase, uppercase, number, or symbol.',
        'PASSWORD_POLICY'
      );
    }
    await repository.updateUser(
      user.userId,
      { passwordHash: await hashPassword(newPassword), updatedAt: new Date().toISOString() },
      { incrementAuthVersion: true }
    );
    try {
      await sendAccountSecurityNotification({
        to: user.email,
        firstName: user.firstName,
        action: 'Your password was changed',
      });
    } catch {
      // Security events are not blocked by email delivery availability.
    }
    return { message: 'Password updated. Sign in again on your devices.' };
  }

  async function bootstrapAdmin(repository, { email, token }) {
    const configuredToken = environment.auth.adminBootstrapToken;
    if (!secureTokenEqual(configuredToken, token)) {
      throw new AppError(403, 'Administrator bootstrap is unavailable.', 'ADMIN_BOOTSTRAP_UNAVAILABLE');
    }
    const user = await repository.getUserByEmail(normalizeEmail(email));
    if (!user || !user.emailVerified || user.accountStatus !== 'ACTIVE') {
      throw new AppError(403, 'Verify an eligible account before administrator provisioning.', 'ADMIN_BOOTSTRAP_UNAVAILABLE');
    }
    return safeUser(await repository.promoteFirstAdmin(user.userId));
  }

  async function setUserRole(repository, actorId, userId, role) {
    if (!['GUEST', 'ADMIN'].includes(role)) {
      throw new AppError(400, 'Role must be GUEST or ADMIN.', 'INVALID_USER_ROLE');
    }
    if (actorId === userId) {
      throw new AppError(400, 'Administrators cannot change their own role.', 'SELF_ROLE_CHANGE_DENIED');
    }
    const user = await repository.getUserById(userId);
    if (!user) throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
    if (user.role === role) return safeUser(user);
    if (
      role === 'ADMIN' &&
      (!user.emailVerified || user.accountStatus !== 'ACTIVE' || typeof user.passwordHash !== 'string')
    ) {
      throw new AppError(409, 'Only verified active accounts can become administrators.', 'ROLE_ACCOUNT_INELIGIBLE');
    }
    return safeUser(await repository.setUserRole(userId, role, user.role));
  }

  return {
    register,
    verifyRegistration,
    verifyEmail,
    verifyPhone,
    requestPhoneChange,
    verifyPhoneChange,
    requestEmailChange,
    verifyEmailChange,
    resendVerification,
    login,
    sendLoginOtp,
    verifyLoginOtp,
    getSession,
    revokeSession,
    rotateSession,
    startPasswordReset,
    finishPasswordReset,
    updateProfile,
    changePassword,
    bootstrapAdmin,
    setUserRole,
  };
}

export const authService = createAuthService();
