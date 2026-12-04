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
import { smsAdapter } from './sms-service.js';

const otpTtlSeconds = 300;
const minimumCodeAgeSeconds = 180;
const resendCooldownSeconds = 60;
const maxAttempts = 5;
const unconfirmedDeliveryMessage =
  'IndiaHost did not confirm delivery. If you received the code, enter it below; otherwise, wait for the resend timer before trying again.';

function currentEpoch(clock) {
  return Math.floor(clock() / 1000);
}

function createOtpHash({ challengeId, phoneHash, destination, code }) {
  return hashOtp({
    challengeId,
    userId: phoneHash,
    purpose: 'test-otp',
    channel: 'sms',
    destination,
    otp: code,
  });
}

export function createTestOtpService({
  smsSender = smsAdapter,
  clock = () => Date.now(),
  otpGenerator = generateOtp,
} = {}) {
  async function sendTestCode(destination, code) {
    try {
      await smsSender.sendOtp({ destination, code, purpose: 'test-otp' });
      return false;
    } catch (error) {
      if (error?.code === 'SMS_DELIVERY_UNCONFIRMED') return true;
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

  async function sendOtp(repository, phoneNumber) {
    if (!/^[6-9]\d{9}$/.test(phoneNumber)) {
      throw new AppError(400, 'Enter a valid 10-digit Indian mobile number.', 'INVALID_PHONE');
    }

    const destination = normalizePhone(phoneNumber);
    const phoneHash = createHash('sha256').update(destination).digest('hex');
    const nowEpoch = currentEpoch(clock);
    const existing = await repository.getTestOtpChallenge(phoneHash);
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
      throw new AppError(429, 'Wait one minute before requesting another test code.', 'TEST_OTP_RESEND_COOLDOWN');
    }

    if (activeChallenge && challengeAge < minimumCodeAgeSeconds) {
      if (activeChallenge.attempts >= maxAttempts) {
        throw new AppError(429, 'Too many attempts. Request a new test code after three minutes.', 'OTP_ATTEMPTS_EXCEEDED');
      }
      const reserved = await repository.reserveTestOtpResend({
        phoneHash,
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
        confirmedMessage: 'The same verification code was sent again.',
        reused: true,
        resendAfterEpoch: nowEpoch + resendCooldownSeconds,
        reissueAfterEpoch: reserved.issuedAtEpoch + minimumCodeAgeSeconds,
        expiresAtEpoch: reserved.expiresAtEpoch,
      });
    }

    const code = otpGenerator();
    const challengeId = randomUUID();
    const challenge = {
      phoneHash,
      challengeId,
      otpHash: createOtpHash({ challengeId, phoneHash, destination, code }),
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
        await repository.discardTestOtpChallenge(phoneHash, challengeId);
      }
      throw error;
    }

    return createSendResult({
      deliveryUnconfirmed,
      confirmedMessage: 'A new verification code was sent.',
      reused: false,
      resendAfterEpoch: nowEpoch + resendCooldownSeconds,
      reissueAfterEpoch: nowEpoch + minimumCodeAgeSeconds,
      expiresAtEpoch: challenge.expiresAtEpoch,
    });
  }

  async function verifyOtp(repository, phoneNumber, code) {
    if (!/^[6-9]\d{9}$/.test(phoneNumber) || !/^\d{6}$/.test(code)) {
      throw new AppError(400, 'Enter a valid mobile number and six-digit code.', 'TEST_OTP_INVALID');
    }

    const destination = normalizePhone(phoneNumber);
    const phoneHash = createHash('sha256').update(destination).digest('hex');
    const challenge = await repository.getTestOtpChallenge(phoneHash);
    const nowEpoch = currentEpoch(clock);
    if (
      !challenge ||
      challenge.expiresAtEpoch <= nowEpoch ||
      challenge.attempts >= maxAttempts ||
      challenge.verifiedAt
    ) {
      throw new AppError(400, 'The test code is invalid or expired.', 'TEST_OTP_INVALID');
    }

    const valid = verifyOtpHash(challenge.otpHash, {
      challengeId: challenge.challengeId,
      userId: phoneHash,
      purpose: 'test-otp',
      channel: 'sms',
      destination,
      otp: code,
    });
    if (!valid) {
      const updated = await repository.incrementTestOtpAttempts({
        phoneHash,
        challengeId: challenge.challengeId,
        nowEpoch,
        maxAttempts,
      });
      if (updated.attempts >= maxAttempts) {
        throw new AppError(429, 'Too many attempts. Request a new test code.', 'OTP_ATTEMPTS_EXCEEDED');
      }
      throw new AppError(400, 'The verification code is incorrect.', 'TEST_OTP_INVALID');
    }

    await repository.consumeTestOtpChallenge({
      phoneHash,
      challengeId: challenge.challengeId,
      otpHash: challenge.otpHash,
      nowEpoch,
      maxAttempts,
    });
    return { verified: true, message: 'The mobile number was verified.' };
  }

  return { sendOtp, verifyOtp };
}

export const testOtpService = createTestOtpService();
