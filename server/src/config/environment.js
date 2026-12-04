import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';

function list(value, fallback = []) {
  return value
    ? value.split(',').map((item) => item.trim()).filter(Boolean)
    : fallback;
}

function boolean(value, fallback = false) {
  if (value === undefined || value === '') return fallback;
  if (value.toLowerCase() === 'true') return true;
  if (value.toLowerCase() === 'false') return false;
  throw new Error('Boolean environment values must be "true" or "false".');
}

function positiveInteger(value, fallback, name) {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return parsed;
}

export const environment = Object.freeze({
  port: Number(process.env.PORT || 5000),
  nodeEnv,
  clientOrigins: list(process.env.CLIENT_ORIGINS || process.env.CLIENT_URL, [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]),
  aws: {
    region: process.env.AWS_REGION || '',
  },
  dataStore: process.env.DATA_STORE || (nodeEnv === 'production' ? 'dynamodb' : 'memory'),
  dynamodb: {
    tableName: process.env.DYNAMODB_TABLE_NAME || '',
    roomsIndex: process.env.DYNAMODB_ROOMS_INDEX || 'GSI1',
    guestBookingsIndex: process.env.DYNAMODB_GUEST_BOOKINGS_INDEX || 'GSI1',
    adminBookingsIndex: process.env.DYNAMODB_ADMIN_BOOKINGS_INDEX || 'GSI2',
  },
  auth: {
    hmacSecret: process.env.AUTH_HMAC_SECRET || '',
    sessionTtlSeconds: positiveInteger(
      process.env.AUTH_SESSION_TTL_SECONDS,
      604800,
      'AUTH_SESSION_TTL_SECONDS'
    ),
    otpTtlSeconds: positiveInteger(process.env.AUTH_OTP_TTL_SECONDS, 300, 'AUTH_OTP_TTL_SECONDS'),
    otpMaxAttempts: positiveInteger(
      process.env.AUTH_OTP_MAX_ATTEMPTS,
      5,
      'AUTH_OTP_MAX_ATTEMPTS'
    ),
    otpResendCooldownSeconds: positiveInteger(
      process.env.AUTH_OTP_RESEND_COOLDOWN_SECONDS,
      60,
      'AUTH_OTP_RESEND_COOLDOWN_SECONDS'
    ),
    requireMobileVerification: boolean(process.env.AUTH_REQUIRE_MOBILE_VERIFICATION, false),
    loginMaxAttempts: positiveInteger(process.env.AUTH_LOGIN_MAX_ATTEMPTS, 5, 'AUTH_LOGIN_MAX_ATTEMPTS'),
    loginLockoutSeconds: positiveInteger(
      process.env.AUTH_LOGIN_LOCKOUT_SECONDS,
      900,
      'AUTH_LOGIN_LOCKOUT_SECONDS'
    ),
    argon2: {
      memoryCost: positiveInteger(process.env.ARGON2_MEMORY_COST_KIB, 19456, 'ARGON2_MEMORY_COST_KIB'),
      timeCost: positiveInteger(process.env.ARGON2_TIME_COST, 2, 'ARGON2_TIME_COST'),
      parallelism: positiveInteger(process.env.ARGON2_PARALLELISM, 1, 'ARGON2_PARALLELISM'),
    },
    adminBootstrapToken: process.env.ADMIN_BOOTSTRAP_TOKEN || '',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: positiveInteger(process.env.SMTP_PORT, 587, 'SMTP_PORT'),
    secure: boolean(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || '',
    fromName: process.env.SMTP_FROM_NAME || 'Hotel Elara',
  },
  sms: {
    enabled: boolean(process.env.SMS_ENABLED, false),
    apiBaseUrl: process.env.SMS_API_BASE_URL || '',
    apiKey: process.env.SMS_API_KEY || '',
    senderId: process.env.SMS_SENDER_ID || '',
    entityId: process.env.SMS_ENTITY_ID || '',
    templateId: process.env.SMS_TEMPLATE_ID || '',
  },
  s3: {
    bucketName: process.env.S3_BUCKET_NAME || '',
    uploadMaxBytes: Number(process.env.S3_UPLOAD_MAX_BYTES || 5242880),
  },
});

export default environment;
