import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';

export function generateOtp() {
  return String(randomInt(100000, 1000000));
}

export function hashOtp({ challengeId, userId, purpose, channel, destination, otp }) {
  const secret = environment.auth.hmacSecret;
  if (Buffer.byteLength(secret) < 32) {
    throw new AppError(503, 'Authentication security is not configured.', 'AUTH_NOT_CONFIGURED');
  }
  return createHmac('sha256', secret)
    .update([challengeId, userId, purpose, channel, destination, otp].join('\0'))
    .digest('hex');
}

export function verifyOtpHash(expectedHash, input) {
  const supplied = Buffer.from(hashOtp(input), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
