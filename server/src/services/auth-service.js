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

const genericRecoveryMessage =
  'If the account can be recovered, instructions will be sent when email delivery is available.';
const genericResendMessage =
  'If the account requires verification, a code will be delivered when the channel is available.';
const deliveryFailureCodes = new Set([
  'EMAIL_DELIVERY_UNAVAILABLE',
  'SMS_DELIVERY_PENDING',
  'SMS_DELIVERY_FAILED',
  'SMS_DELIVERY_TIMEOUT',
  'SMS_PROVIDER_RATE_LIMITED',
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

export function safeUser(user) {
  if (!user) return null;
  return {
    userId: user.userId,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phoneNumber: user.phoneNumber || '',
    role: user.role,
    emailVerified: Boolean(user.emailVerified),
    phoneVerified: Boolean(user.phoneVerified),
    accountStatus: user.accountStatus,
  };
}

function statusAfterVerification(user, emailVerified, phoneVerified) {
  if (['DISABLED', 'PASSWORD_RESET_REQUIRED'].includes(user.accountStatus)) {
    return user.accountStatus;
  }
  return emailVerified && (!environment.auth.requireMobileVerification || phoneVerified)
    ? 'ACTIVE'
    : 'PENDING_VERIFICATION';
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
  await repository.createOtpChallenge(challenge, cooldownCutoffEpoch);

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
  } catch (error) {
    await repository.discardOtpChallenge({
      userId: user.userId,
      purpose,
      channel,
      challengeId: challenge.challengeId,
    });
    if (!(error instanceof AppError)) {
      console.warn('OTP delivery failed.', {
        channel,
        purpose,
        name: error.name,
      });
      throw new AppError(
        503,
        channel === 'email' ? 'Email delivery could not be completed.' : 'Mobile delivery could not be completed.',
        channel === 'email' ? 'EMAIL_DELIVERY_UNAVAILABLE' : 'SMS_DELIVERY_FAILED'
      );
    }
    throw error;
  }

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
      throw new AppError(429, 'Too many verification attempts. Request a new code.', 'OTP_ATTEMPTS_EXCEEDED');
    }
    throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
  }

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
    const normalizedEmail = normalizeEmail(input.email);
    const normalizedPhoneNumber = normalizePhone(input.phoneNumber);
    const passwordHash = await hashPassword(input.password);
    const now = new Date().toISOString();
    const user = {
      userId: randomUUID(),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: normalizedEmail,
      normalizedEmail,
      phoneNumber: normalizedPhoneNumber,
      normalizedPhoneNumber,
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
    await sendChallenge({
      repository,
      user,
      purpose: 'verify-email',
      channel: 'email',
      destination: normalizedEmail,
      emailSender,
      smsSender,
    });

    let mobileDelivery = 'disabled';
    let message = 'A verification code was accepted for delivery to your email address.';
    if (environment.auth.requireMobileVerification && environment.sms.enabled) {
      try {
        await sendChallenge({
          repository,
          user,
          purpose: 'verify-phone',
          channel: 'sms',
          destination: normalizedPhoneNumber,
          emailSender,
          smsSender,
        });
        mobileDelivery = 'accepted';
      } catch (error) {
        if (!deliveryFailureCodes.has(error.code)) throw error;
        mobileDelivery = 'pending';
        message = 'Email verification was accepted for delivery. Mobile verification delivery is pending.';
      }
    } else if (environment.auth.requireMobileVerification) {
      mobileDelivery = 'pending';
      message = 'Email verification was accepted for delivery. Mobile verification is pending SMS provider setup.';
    }

    return {
      message,
      userId: user.userId,
      mobileDelivery,
    };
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

  async function verifyPhone(repository, { email, code }) {
    const user = await repository.getUserByEmail(normalizeEmail(email));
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

  async function requestPhoneChange(repository, user, phoneNumber) {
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
    return { message: 'A verification code was accepted by the mobile delivery provider.' };
  }

  async function verifyPhoneChange(repository, user, code) {
    const updatedUser = await checkAndConsumeOtp(repository, {
      user,
      purpose: 'change-phone',
      channel: 'sms',
      code,
    });
    return safeUser(updatedUser);
  }

  async function requestEmailChange(repository, user, email) {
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
    return { message: 'A verification code was accepted for delivery to the new email address.' };
  }

  async function verifyEmailChange(repository, user, code) {
    const updatedUser = await checkAndConsumeOtp(repository, {
      user,
      purpose: 'change-email',
      channel: 'email',
      code,
    });
    return safeUser(updatedUser);
  }

  async function resendVerification(repository, { email, channel = 'email' }) {
    assertAuthHmacConfigured();
    const user = await repository.getUserByEmail(normalizeEmail(email));
    if (!user || (channel === 'email' && user.emailVerified) || (channel === 'sms' && user.phoneVerified)) {
      return { message: genericResendMessage };
    }
    try {
      await sendChallenge({
        repository,
        user,
        purpose: channel === 'email' ? 'verify-email' : 'verify-phone',
        channel,
        destination: channel === 'email' ? user.email : user.phoneNumber,
        emailSender,
        smsSender,
      });
    } catch (error) {
      if (error.code === 'OTP_RESEND_COOLDOWN' || deliveryFailureCodes.has(error.code)) {
        return { message: genericResendMessage };
      }
      throw error;
    }
    return { message: genericResendMessage };
  }

  async function login(
    repository,
    { email, password },
    { admin = false, userAgent = '', priorToken = '' } = {}
  ) {
    const user = await repository.getUserByEmail(normalizeEmail(email));
    const validPassword = await verifyPassword(user?.passwordHash, password);
    const nowEpoch = Math.floor(Date.now() / 1000);
    if (!user || !validPassword) {
      if (user) {
        await repository.recordFailedLogin(user.userId, {
          maxAttempts: environment.auth.loginMaxAttempts,
          lockoutSeconds: environment.auth.loginLockoutSeconds,
          nowEpoch,
        });
      }
      throw new AppError(401, 'The email or password is incorrect.', 'INVALID_CREDENTIALS');
    }
    if (user.lockedUntilEpoch > nowEpoch) {
      throw new AppError(401, 'The email or password is incorrect.', 'INVALID_CREDENTIALS');
    }
    if (user.accountStatus === 'DISABLED') {
      throw new AppError(403, 'This account is disabled. Contact Hotel Elara support.', 'ACCOUNT_DISABLED');
    }
    if (user.accountStatus === 'PASSWORD_RESET_REQUIRED' || !user.passwordHash) {
      throw new AppError(403, 'Reset your password before signing in.', 'PASSWORD_RESET_REQUIRED');
    }
    if (!user.emailVerified || (environment.auth.requireMobileVerification && !user.phoneVerified)) {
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

  async function startPasswordReset(repository, email) {
    assertAuthHmacConfigured();
    const user = await repository.getUserByEmail(normalizeEmail(email));
    if (user && user.accountStatus !== 'DISABLED') {
      try {
        await sendChallenge({
          repository,
          user,
          purpose: 'password-reset',
          channel: 'email',
          destination: user.email,
          emailSender,
          smsSender,
        });
      } catch (error) {
        if (error.code !== 'OTP_RESEND_COOLDOWN' && !deliveryFailureCodes.has(error.code)) {
          throw error;
        }
      }
    }
    return { message: genericRecoveryMessage };
  }

  async function finishPasswordReset(repository, { email, code, newPassword }) {
    if (!validatePassword(newPassword)) {
      throw new AppError(
        400,
        'Use at most 128 characters with at least three character types: lowercase, uppercase, number, or symbol.',
        'PASSWORD_POLICY'
      );
    }
    const user = await repository.getUserByEmail(normalizeEmail(email));
    if (!user || user.accountStatus === 'DISABLED') {
      await verifyPassword(null, newPassword);
      throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
    }
    const passwordHash = await hashPassword(newPassword);
    const emailVerified = true;
    const accountStatus = statusAfterVerification(
      { ...user, accountStatus: user.accountStatus === 'PASSWORD_RESET_REQUIRED' ? 'PENDING_VERIFICATION' : user.accountStatus },
      emailVerified,
      Boolean(user.phoneVerified)
    );
    await checkAndConsumeOtp(repository, {
      user,
      purpose: 'password-reset',
      channel: 'email',
      code,
      updates: { passwordHash, emailVerified, accountStatus, failedLoginAttempts: 0 },
      incrementAuthVersion: true,
    });
    try {
      await sendPasswordResetConfirmation({
        to: user.email,
        firstName: user.firstName,
      });
    } catch {
      // A password reset remains successful even if confirmation email delivery fails.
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
    verifyEmail,
    verifyPhone,
    requestPhoneChange,
    verifyPhoneChange,
    requestEmailChange,
    verifyEmailChange,
    resendVerification,
    login,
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
