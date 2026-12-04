import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';

function otpEncryptionKey() {
  const secret = environment.auth.hmacSecret;
  if (Buffer.byteLength(secret) < 32) {
    throw new AppError(503, 'Authentication security is not configured.', 'AUTH_NOT_CONFIGURED');
  }
  return createHmac('sha256', secret).update('otp-resend-encryption-v1').digest();
}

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

export function encryptOtpForResend({ challengeId, otp }) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', otpEncryptionKey(), nonce);
  cipher.setAAD(Buffer.from(challengeId));
  const encrypted = Buffer.concat([cipher.update(otp, 'utf8'), cipher.final()]);
  return [
    nonce.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
}

export function decryptOtpForResend({ challengeId, encryptedOtp }) {
  try {
    const [nonce, tag, encrypted] = encryptedOtp.split('.').map((part) => Buffer.from(part, 'base64url'));
    if (!nonce || !tag || !encrypted || nonce.length !== 12 || tag.length !== 16) {
      throw new Error('Invalid encrypted OTP.');
    }
    const decipher = createDecipheriv('aes-256-gcm', otpEncryptionKey(), nonce);
    decipher.setAAD(Buffer.from(challengeId));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(503, 'The stored verification code cannot be recovered.', 'OTP_STORAGE_ERROR');
  }
}
