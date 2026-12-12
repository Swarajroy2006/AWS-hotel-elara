import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({
  path: fileURLToPath(new URL('../../.env', import.meta.url)),
});

const nodeEnv = process.env.NODE_ENV || 'development';
const otpTestPageEnabled = boolean(process.env.INDIAHOST_OTP_TEST_PAGE_ENABLED, true);
const paymentMode = (process.env.PAYMENT_MODE || 'test').trim().toLowerCase();
const razorpayKeyId = (process.env.RAZORPAY_KEY_ID || '').trim();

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

function unitInterval(value, fallback, name) {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1) {
    throw new Error(`${name} must be a number greater than 0 and at most 1.`);
  }
  return parsed;
}

function optionalHttpUrl(value, name) {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${name} must be a valid HTTP or HTTPS URL.`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`${name} must use HTTP or HTTPS.`);
  }
  return trimmed;
}

const contactRecipients = [
  ...new Set([
    ...list(process.env.CONTACT_EMAIL, ['info@hotelelara.xyz']),
    'admin@hotelelara.xyz',
  ]),
];

const legacySmtpProvider = (process.env.SMTP_PROVIDER || 'ses').trim().toLowerCase();
const emailProvider = (
  process.env.EMAIL_PROVIDER
  || (legacySmtpProvider === 'brevo' ? 'brevo-smtp' : legacySmtpProvider)
).trim().toLowerCase();
if (!['ses', 'brevo-smtp', 'brevo-api'].includes(emailProvider)) {
  throw new Error('EMAIL_PROVIDER must be "ses", "brevo-smtp", or "brevo-api".');
}

const smtpSettings = emailProvider === 'brevo-smtp'
  ? {
    host: process.env.BREVO_SMTP_HOST || 'smtp-relay.brevo.com',
    port: positiveInteger(process.env.BREVO_SMTP_PORT, 587, 'BREVO_SMTP_PORT'),
    secure: boolean(process.env.BREVO_SMTP_SECURE, false),
    user: process.env.BREVO_SMTP_USER || '',
    pass: process.env.BREVO_SMTP_KEY || '',
  }
  : emailProvider === 'ses'
    ? {
      host: process.env.SMTP_HOST || 'email-smtp.ap-south-1.amazonaws.com',
      port: positiveInteger(process.env.SMTP_PORT, 587, 'SMTP_PORT'),
      secure: boolean(process.env.SMTP_SECURE, false),
      user: process.env.SMTP_USER || '',
      pass: process.env.SMTP_PASS || '',
    }
    : {};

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
  lex: {
    region: (process.env.LEX_REGION || 'us-east-1').trim(),
    botId: (process.env.LEX_BOT_ID || '').trim(),
    botAliasId: (process.env.LEX_BOT_ALIAS_ID || '').trim(),
    localeId: (process.env.LEX_LOCALE_ID || 'en_US').trim(),
  },
  dataStore: process.env.DATA_STORE || (nodeEnv === 'production' ? 'dynamodb' : 'memory'),
  dynamodb: {
    tableName: process.env.DYNAMODB_TABLE_NAME || '',
    roomsIndex: process.env.DYNAMODB_ROOMS_INDEX || 'GSI1',
    guestBookingsIndex: process.env.DYNAMODB_GUEST_BOOKINGS_INDEX || 'GSI1',
    adminBookingsIndex: process.env.DYNAMODB_ADMIN_BOOKINGS_INDEX || 'GSI2',
    paymentOrdersIndex: process.env.DYNAMODB_PAYMENT_ORDERS_INDEX || 'GSI3',
    emailEventsIndex: process.env.DYNAMODB_EMAIL_EVENTS_INDEX || 'GSI4',
  },
  payment: {
    mode: paymentMode,
    razorpayKeyId,
    razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
    razorpayWebhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
    holdMinutes: positiveInteger(process.env.PAYMENT_HOLD_MINUTES, 15, 'PAYMENT_HOLD_MINUTES'),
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
      180,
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
    provider: emailProvider,
    ...smtpSettings,
    from: process.env.SMTP_FROM || 'no-reply@hotelelara.xyz',
    fromName: process.env.SMTP_FROM_NAME || 'Hotel Elara',
  },
  email: {
    provider: emailProvider,
    brevoApiKey: process.env.BREVO_API_KEY || '',
    enabled: boolean(process.env.EMAIL_ENABLED, true),
    verificationEnabled: boolean(process.env.EMAIL_VERIFICATION_ENABLED, true),
    testPageEnabled: otpTestPageEnabled,
    otpExpirySeconds: positiveInteger(
      process.env.EMAIL_OTP_EXPIRY_SECONDS,
      process.env.AUTH_OTP_TTL_SECONDS ? Number(process.env.AUTH_OTP_TTL_SECONDS) : 300,
      'EMAIL_OTP_EXPIRY_SECONDS'
    ),
    otpMaxAttempts: positiveInteger(
      process.env.EMAIL_OTP_MAX_ATTEMPTS,
      process.env.AUTH_OTP_MAX_ATTEMPTS ? Number(process.env.AUTH_OTP_MAX_ATTEMPTS) : 5,
      'EMAIL_OTP_MAX_ATTEMPTS'
    ),
    otpResendCooldownSeconds: positiveInteger(
      process.env.EMAIL_OTP_RESEND_COOLDOWN_SECONDS,
      process.env.AUTH_OTP_RESEND_COOLDOWN_SECONDS ? Number(process.env.AUTH_OTP_RESEND_COOLDOWN_SECONDS) : 60,
      'EMAIL_OTP_RESEND_COOLDOWN_SECONDS'
    ),
    contactRecipient: contactRecipients[0],
    contactRecipients,
    workerEnabled: boolean(process.env.EMAIL_WORKER_ENABLED, false),
    workerPollMs: positiveInteger(process.env.EMAIL_WORKER_POLL_MS, 5000, 'EMAIL_WORKER_POLL_MS'),
    workerBatchSize: positiveInteger(process.env.EMAIL_WORKER_BATCH_SIZE, 10, 'EMAIL_WORKER_BATCH_SIZE'),
    workerConcurrency: positiveInteger(process.env.EMAIL_WORKER_CONCURRENCY, 2, 'EMAIL_WORKER_CONCURRENCY'),
  },
  sms: {
    enabled: Boolean(process.env.INDIAHOST_OTP_USERNAME && process.env.INDIAHOST_OTP_KEY),
    apiUrl: process.env.INDIAHOST_OTP_API_URL || 'https://otp.indiahost.org/send_otp.php',
    username: process.env.INDIAHOST_OTP_USERNAME || '',
    key: process.env.INDIAHOST_OTP_KEY || '',
    testPageEnabled: otpTestPageEnabled,
    timeoutSeconds: positiveInteger(
      process.env.INDIAHOST_OTP_TIMEOUT_SECONDS,
      10,
      'INDIAHOST_OTP_TIMEOUT_SECONDS'
    ),
  },
  s3: {
    bucketName: process.env.S3_BUCKET_NAME || '',
    uploadMaxBytes: positiveInteger(process.env.S3_UPLOAD_MAX_BYTES, 5242880, 'S3_UPLOAD_MAX_BYTES'),
    publicAssetPrefix: process.env.S3_PUBLIC_ASSET_PREFIX || 'public',
    publicAssetVersion: process.env.S3_PUBLIC_ASSET_VERSION || 'v1',
    presignedUrlTtlSeconds: positiveInteger(
      process.env.S3_PRESIGNED_URL_TTL_SECONDS,
      900,
      'S3_PRESIGNED_URL_TTL_SECONDS'
    ),
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    profilePhotoUploadPreset: process.env.CLOUDINARY_PROFILE_PHOTO_UPLOAD_PRESET || 'hotel_elara_profile_photos',
    profilePhotoMaxBytes: 5242880,
  },
  observability: {
    enabled: boolean(process.env.OBSERVABILITY_ENABLED, true),
    metricsEnabled: boolean(process.env.OBSERVABILITY_METRICS_ENABLED, true),
    alertsEnabled: boolean(process.env.OBSERVABILITY_ALERTS_ENABLED, false),
    alertWebhookUrl: optionalHttpUrl(
      process.env.OBSERVABILITY_ALERT_WEBHOOK_URL,
      'OBSERVABILITY_ALERT_WEBHOOK_URL'
    ),
    alertCooldownSeconds: positiveInteger(
      process.env.OBSERVABILITY_ALERT_COOLDOWN_SECONDS,
      300,
      'OBSERVABILITY_ALERT_COOLDOWN_SECONDS'
    ),
    fiveXxRateThreshold: unitInterval(
      process.env.OBSERVABILITY_5XX_RATE_THRESHOLD,
      0.05,
      'OBSERVABILITY_5XX_RATE_THRESHOLD'
    ),
    latencyMsThreshold: positiveInteger(
      process.env.OBSERVABILITY_LATENCY_MS_THRESHOLD,
      2000,
      'OBSERVABILITY_LATENCY_MS_THRESHOLD'
    ),
    failedPaymentThreshold: positiveInteger(
      process.env.OBSERVABILITY_FAILED_PAYMENT_THRESHOLD,
      5,
      'OBSERVABILITY_FAILED_PAYMENT_THRESHOLD'
    ),
    providerFailureThreshold: positiveInteger(
      process.env.OBSERVABILITY_PROVIDER_FAILURE_THRESHOLD,
      3,
      'OBSERVABILITY_PROVIDER_FAILURE_THRESHOLD'
    ),
    dynamodbThrottleThreshold: positiveInteger(
      process.env.OBSERVABILITY_DYNAMODB_THROTTLE_THRESHOLD,
      3,
      'OBSERVABILITY_DYNAMODB_THROTTLE_THRESHOLD'
    ),
    otpFailureThreshold: positiveInteger(
      process.env.OBSERVABILITY_OTP_FAILURE_THRESHOLD,
      5,
      'OBSERVABILITY_OTP_FAILURE_THRESHOLD'
    ),
    providerHealthCacheTtlMs: positiveInteger(
      process.env.OBSERVABILITY_PROVIDER_HEALTH_CACHE_TTL_MS,
      60000,
      'OBSERVABILITY_PROVIDER_HEALTH_CACHE_TTL_MS'
    ),
  },
});

export function validatePaymentEnvironment(config = environment) {
  const invalid = [];
  if (config.payment.mode !== 'test') {
    invalid.push('PAYMENT_MODE=test (live payments are not supported)');
  }
  if (config.payment.razorpayKeyId && !/^rzp_test_[A-Za-z0-9]+$/.test(config.payment.razorpayKeyId)) {
    invalid.push('RAZORPAY_KEY_ID (must be a Razorpay Test Mode key beginning with rzp_test_)');
  }
  if (config.payment.holdMinutes > 60) {
    invalid.push('PAYMENT_HOLD_MINUTES (must not exceed 60)');
  }
  if (invalid.length) throw new Error(`Invalid payment configuration: ${invalid.join(', ')}.`);
}

function validateS3AssetSettings(config) {
  const invalid = [];
  if (!/^[a-z0-9-]+$/.test(config.s3.publicAssetPrefix)) {
    invalid.push('S3_PUBLIC_ASSET_PREFIX (a single lowercase path segment)');
  }
  if (!/^[A-Za-z0-9._-]+$/.test(config.s3.publicAssetVersion) || config.s3.publicAssetVersion.includes('..')) {
    invalid.push('S3_PUBLIC_ASSET_VERSION (a single safe path segment)');
  }
  if (config.s3.presignedUrlTtlSeconds > 3600) {
    invalid.push('S3_PRESIGNED_URL_TTL_SECONDS (must not exceed 3600)');
  }
  if (invalid.length) throw new Error(`Invalid S3 configuration: ${invalid.join(', ')}.`);
}

validatePaymentEnvironment(environment);
validateS3AssetSettings(environment);

export function validateProductionEnvironment(config = environment) {
  if (config.nodeEnv !== 'production') return;

  const invalid = [];
  if (config.dataStore !== 'dynamodb') invalid.push('DATA_STORE=dynamodb');
  if (!config.aws.region) invalid.push('AWS_REGION');
  if (!config.dynamodb.tableName) invalid.push('DYNAMODB_TABLE_NAME');
  if (!config.lex.botId) invalid.push('LEX_BOT_ID');
  if (!config.lex.botAliasId) invalid.push('LEX_BOT_ALIAS_ID');
  if (!config.lex.localeId) invalid.push('LEX_LOCALE_ID');
  if (Buffer.byteLength(config.auth.hmacSecret) < 32) invalid.push('AUTH_HMAC_SECRET (at least 32 bytes)');
  if (
    !config.clientOrigins.length ||
    config.clientOrigins.some((origin) => {
      try {
        const parsed = new URL(origin);
        return parsed.protocol !== 'https:' || parsed.origin !== origin;
      } catch {
        return true;
      }
    })
  ) {
    invalid.push('CLIENT_ORIGINS (exact HTTPS origins)');
  }
  const provider = config.email.provider || config.smtp.provider || 'ses';
  if (!config.smtp.from) invalid.push('SMTP_FROM');
  if (provider === 'brevo-api') {
    if (config.email.enabled && !config.email.brevoApiKey) invalid.push('BREVO_API_KEY');
  } else {
    const hostSetting = provider === 'brevo-smtp' ? 'BREVO_SMTP_HOST' : 'SMTP_HOST';
    const userSetting = provider === 'brevo-smtp' ? 'BREVO_SMTP_USER' : 'SMTP_USER';
    const passSetting = provider === 'brevo-smtp' ? 'BREVO_SMTP_KEY' : 'SMTP_PASS';
    if (!config.smtp.host) invalid.push(hostSetting);
    if (config.email.enabled && (!config.smtp.user || !config.smtp.pass)) {
      invalid.push(`${userSetting} and ${passSetting} (${provider.toUpperCase()} credentials)`);
    }
    if (Boolean(config.smtp.user) !== Boolean(config.smtp.pass)) {
      invalid.push(`${userSetting} and ${passSetting} must be configured together`);
    }
  }
  if (!config.s3.bucketName) invalid.push('S3_BUCKET_NAME');
  if (!config.cloudinary.cloudName) invalid.push('CLOUDINARY_CLOUD_NAME');
  if (!config.cloudinary.apiKey) invalid.push('CLOUDINARY_API_KEY');
  if (!config.cloudinary.apiSecret) invalid.push('CLOUDINARY_API_SECRET');

  if (invalid.length) {
    throw new Error(`Invalid production configuration: ${invalid.join(', ')}.`);
  }
  validateS3AssetSettings(config);
}

export default environment;
