import { createHash, randomUUID } from 'node:crypto';
import { AppError } from '../utils/app-error.js';
import { normalizePhone } from './auth-service.js';
import {
  decryptOtpForResend,
  encryptOtpForResend,
  generateOtp,
  hashOtp,
  verifyOtpHash,
} from './otp-service.js';
import { sendTestOtpEmail } from './email-service.js';
import { smsAdapter } from './sms-service.js';
import { environment } from '../config/environment.js';
import { recordOtpMetric } from '../observability/metrics.js';

const otpTtlSeconds = 300;
const minimumCodeAgeSeconds = 180;
const resendCooldownSeconds = 60;
const maxAttempts = 5;
const unconfirmedDeliveryMessage =
  'DLT PROVIDER did not confirm delivery. If you received the code, enter it below; otherwise, wait for the resend timer before trying again.';

function currentEpoch(clock) {
  return Math.floor(clock() / 1000);
}

function createOtpHash({ challengeId, destinationHash, destination, channel, code }) {
  return hashOtp({
    challengeId,
    userId: destinationHash,
    purpose: channel === 'sms' ? 'test-otp' : 'test-email-otp',
    channel,
    destination,
    otp: code,
  });
}

function createOtpTestService({
  channel,
  normalizeDestination,
  isValidDestination,
  hashDestination,
  deliverCode,
  isDeliveryUnconfirmed = () => false,
  messages,
  clock = () => Date.now(),
  otpGenerator = generateOtp,
}) {
  const purpose = channel === 'sms' ? 'test-otp' : 'test-email-otp';
  const provider = channel === 'sms' ? 'indiahost' : environment.email.provider;

  async function sendTestCode(destination, code) {
    const startedAt = process.hrtime.bigint();
    try {
      await deliverCode(destination, code);
      const durationMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
      recordOtpMetric('otp_requests_total', { channel, purpose, provider, outcome: 'accepted' });
      recordOtpMetric('otp_delivery_duration_ms', { channel, purpose, provider, outcome: 'accepted' }, durationMs);
      return false;
    } catch (error) {
      const durationMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
      if (isDeliveryUnconfirmed(error)) {
        recordOtpMetric('otp_requests_total', { channel, purpose, provider, outcome: 'unconfirmed' });
        recordOtpMetric('otp_delivery_duration_ms', { channel, purpose, provider, outcome: 'unconfirmed' }, durationMs);
        return true;
      }
      recordOtpMetric('otp_requests_total', { channel, purpose, provider, outcome: 'failed' });
      recordOtpMetric('otp_delivery_duration_ms', { channel, purpose, provider, outcome: 'failed' }, durationMs);
      recordOtpMetric('otp_delivery_failures_total', {
        channel,
        purpose,
        provider,
        failure_category: error?.code || 'delivery_failed',
      });
      throw error;
    }
  }

  function createSendResult({
    deliveryUnconfirmed,
    confirmedMessage,
    reused,
    resendAfterEpoch,
    reissueAfterEpoch,
    expiresAtEpoch,
  }) {
    return {
      message: deliveryUnconfirmed ? unconfirmedDeliveryMessage : confirmedMessage,
      ...(deliveryUnconfirmed ? { deliveryStatus: 'unconfirmed' } : {}),
      reused,
      resendAfterEpoch,
      reissueAfterEpoch,
      expiresAtEpoch,
    };
  }

  async function sendOtp(repository, destinationInput) {
    if (typeof destinationInput !== 'string' || !isValidDestination(destinationInput)) {
      throw new AppError(400, messages.invalidDestination, messages.invalidDestinationCode);
    }

    const destination = normalizeDestination(destinationInput);
    const destinationHash = createHash('sha256').update(hashDestination(destination)).digest('hex');
    const nowEpoch = currentEpoch(clock);
    const existing = await repository.getTestOtpChallenge(destinationHash);
    const activeChallenge = existing &&
      existing.expiresAtEpoch > nowEpoch &&
      !existing.verifiedAt
      ? existing
      : null;
    const challengeAge = activeChallenge
      ? nowEpoch - activeChallenge.issuedAtEpoch
      : Number.POSITIVE_INFINITY;

    if (
      activeChallenge &&
      activeChallenge.lastSentAtEpoch > nowEpoch - resendCooldownSeconds
    ) {
      recordOtpMetric('otp_rate_limited_total', { channel, purpose });
      throw new AppError(429, messages.resendCooldown, 'TEST_OTP_RESEND_COOLDOWN');
    }

    if (activeChallenge && challengeAge < minimumCodeAgeSeconds) {
      if (activeChallenge.attempts >= maxAttempts) {
        recordOtpMetric('otp_rate_limited_total', { channel, purpose });
        throw new AppError(429, messages.attemptsExceeded, 'OTP_ATTEMPTS_EXCEEDED');
      }
      const reserved = await repository.reserveTestOtpResend({
        destinationHash,
        challengeId: activeChallenge.challengeId,
        nowEpoch,
        cooldownSeconds: resendCooldownSeconds,
        maxAttempts,
      });
      const code = decryptOtpForResend({
        challengeId: reserved.challengeId,
        encryptedOtp: reserved.encryptedOtp,
      });
      const deliveryUnconfirmed = await sendTestCode(destination, code);
      return createSendResult({
        deliveryUnconfirmed,
        confirmedMessage: messages.resendConfirmed,
        reused: true,
        resendAfterEpoch: nowEpoch + resendCooldownSeconds,
        reissueAfterEpoch: reserved.issuedAtEpoch + minimumCodeAgeSeconds,
        expiresAtEpoch: reserved.expiresAtEpoch,
      });
    }

    const code = otpGenerator();
    const challengeId = randomUUID();
    const challenge = {
      destinationHash,
      challengeId,
      otpHash: createOtpHash({ challengeId, destinationHash, destination, channel, code }),
      encryptedOtp: encryptOtpForResend({ challengeId, otp: code }),
      issuedAtEpoch: nowEpoch,
      lastSentAtEpoch: nowEpoch,
      expiresAtEpoch: nowEpoch + otpTtlSeconds,
      attempts: 0,
    };

    await repository.putTestOtpChallenge(challenge, {
      expectedChallengeId: existing?.challengeId,
      nowEpoch,
    });

    let deliveryUnconfirmed;
    try {
      deliveryUnconfirmed = await sendTestCode(destination, code);
    } catch (error) {
      if (activeChallenge) {
        await repository.restoreTestOtpChallenge(activeChallenge, challengeId);
      } else {
        await repository.discardTestOtpChallenge(destinationHash, challengeId);
      }
      throw error;
    }

    return createSendResult({
      deliveryUnconfirmed,
      confirmedMessage: messages.sendConfirmed,
      reused: false,
      resendAfterEpoch: nowEpoch + resendCooldownSeconds,
      reissueAfterEpoch: nowEpoch + minimumCodeAgeSeconds,
      expiresAtEpoch: challenge.expiresAtEpoch,
    });
  }

  async function verifyOtp(repository, destinationInput, code) {
    if (
      typeof destinationInput !== 'string' ||
      !isValidDestination(destinationInput) ||
      !/^\d{6}$/.test(code)
    ) {
      throw new AppError(400, messages.invalidCodeInput, messages.invalidCodeCode);
    }

    const destination = normalizeDestination(destinationInput);
    const destinationHash = createHash('sha256').update(hashDestination(destination)).digest('hex');
    const challenge = await repository.getTestOtpChallenge(destinationHash);
    const nowEpoch = currentEpoch(clock);
    if (
      !challenge ||
      challenge.expiresAtEpoch <= nowEpoch ||
      challenge.attempts >= maxAttempts ||
      challenge.verifiedAt
    ) {
      if (challenge && challenge.expiresAtEpoch <= nowEpoch) {
        recordOtpMetric('otp_expired_total', { channel, purpose });
        recordOtpMetric('otp_verification_failure_total', { channel, purpose, failure_category: 'expired' });
      } else {
        recordOtpMetric('otp_verification_failure_total', { channel, purpose, failure_category: 'invalid_or_missing' });
      }
      throw new AppError(400, messages.invalidCodeMessage, messages.invalidCodeCode);
    }

    const valid = verifyOtpHash(challenge.otpHash, {
      challengeId: challenge.challengeId,
      userId: destinationHash,
      purpose: channel === 'sms' ? 'test-otp' : 'test-email-otp',
      channel,
      destination,
      otp: code,
    });
    if (!valid) {
      const updated = await repository.incrementTestOtpAttempts({
        destinationHash,
        challengeId: challenge.challengeId,
        nowEpoch,
        maxAttempts,
      });
      if (updated.attempts >= maxAttempts) {
        recordOtpMetric('otp_rate_limited_total', { channel, purpose });
        recordOtpMetric('otp_verification_failure_total', { channel, purpose, failure_category: 'attempts_exceeded' });
        throw new AppError(429, messages.attemptsExceeded, 'OTP_ATTEMPTS_EXCEEDED');
      }
      recordOtpMetric('otp_verification_failure_total', { channel, purpose, failure_category: 'code_mismatch' });
      throw new AppError(400, messages.incorrectCode, messages.invalidCodeCode);
    }

    await repository.consumeTestOtpChallenge({
      destinationHash,
      challengeId: challenge.challengeId,
      otpHash: challenge.otpHash,
      nowEpoch,
      maxAttempts,
    });
    recordOtpMetric('otp_verification_success_total', { channel, purpose });
    return { verified: true, message: messages.verified };
  }

  return { sendOtp, verifyOtp };
}

export function createTestOtpService({
  smsSender = smsAdapter,
  clock,
  otpGenerator,
} = {}) {
  return createOtpTestService({
    channel: 'sms',
    normalizeDestination: normalizePhone,
    isValidDestination: (value) => /^[6-9]\d{9}$/.test(value),
    hashDestination: (value) => value,
    deliverCode: (destination, code) => smsSender.sendOtp({
      destination,
      code,
      purpose: 'test-otp',
    }),
    isDeliveryUnconfirmed: (error) => error?.code === 'SMS_DELIVERY_UNCONFIRMED',
    messages: {
      invalidDestination: 'Enter a valid 10-digit Indian mobile number.',
      invalidDestinationCode: 'INVALID_PHONE',
      resendCooldown: 'Wait one minute before requesting another test code.',
      attemptsExceeded: 'Too many attempts. Request a new test code after three minutes.',
      resendConfirmed: 'The same verification code was sent again.',
      sendConfirmed: 'A new verification code was sent.',
      invalidCodeInput: 'Enter a valid mobile number and six-digit code.',
      invalidCodeMessage: 'The test code is invalid or expired.',
      invalidCodeCode: 'TEST_OTP_INVALID',
      incorrectCode: 'The verification code is incorrect.',
      verified: 'The mobile number was verified.',
    },
    clock,
    otpGenerator,
  });
}

export function createTestEmailOtpService({
  emailSender = sendTestOtpEmail,
  clock,
  otpGenerator,
} = {}) {
  return createOtpTestService({
    channel: 'email',
    normalizeDestination: (value) => value.trim().toLowerCase(),
    isValidDestination: (value) => value.length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    hashDestination: (value) => `email:${value}`,
    deliverCode: (destination, code) => emailSender({ to: destination, code }),
    messages: {
      invalidDestination: 'Enter a valid email address.',
      invalidDestinationCode: 'INVALID_EMAIL',
      resendCooldown: 'Wait one minute before requesting another test code.',
      attemptsExceeded: 'Too many attempts. Request a new test code after three minutes.',
      resendConfirmed: 'The same verification code was sent again.',
      sendConfirmed: 'A test verification code was accepted by the SMTP server.',
      invalidCodeInput: 'Enter a valid email address and six-digit code.',
      invalidCodeMessage: 'The test code is invalid or expired.',
      invalidCodeCode: 'TEST_EMAIL_OTP_INVALID',
      incorrectCode: 'The verification code is incorrect.',
      verified: 'The email address was verified.',
    },
    clock,
    otpGenerator,
  });
}

export const testOtpService = createTestOtpService();
export const testEmailOtpService = createTestEmailOtpService();
