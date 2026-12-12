import test from 'node:test';
import assert from 'node:assert/strict';
import { isAdminUser, requireAdmin, requireAuth } from '../src/middleware/auth.js';
import { validateRoomImage } from '../src/services/s3-service.js';
import { profileSchema, registerSchema } from '../src/validators/schemas.js';
import { environment, validateProductionEnvironment } from '../src/config/environment.js';

test('production startup requires DynamoDB, secure origins, auth, SMTP, and S3 configuration', () => {
  const validConfig = {
    ...environment,
    nodeEnv: 'production',
    dataStore: 'dynamodb',
    clientOrigins: ['https://hotel.example.com'],
    aws: { region: 'ap-south-1' },
    dynamodb: { tableName: 'hotel-elara-main' },
    lex: { ...environment.lex, botId: 'test-bot-id', botAliasId: 'test-alias-id' },
    auth: { hmacSecret: 'a'.repeat(32) },
    email: { ...environment.email, provider: 'ses', brevoApiKey: '' },
    smtp: { host: 'smtp.example.com', from: 'hotel@example.com', user: 'smtp-user', pass: 'smtp-pass' },
    s3: { ...environment.s3, bucketName: 'hotel-elara-images' },
    cloudinary: { ...environment.cloudinary, cloudName: 'hotel', apiKey: 'key', apiSecret: 'secret' },
  };
  assert.doesNotThrow(() => validateProductionEnvironment(validConfig));

  const invalidConfig = {
    ...validConfig,
    dataStore: 'memory',
    clientOrigins: ['http://localhost:5173'],
    aws: { region: '' },
    dynamodb: { tableName: '' },
    auth: { hmacSecret: '' },
    smtp: { host: '', from: '', user: 'mailer', pass: '' },
    s3: { ...environment.s3, bucketName: '' },
  };
  assert.throws(
    () => validateProductionEnvironment(invalidConfig),
    /DATA_STORE=dynamodb.*AWS_REGION.*DYNAMODB_TABLE_NAME.*AUTH_HMAC_SECRET.*CLIENT_ORIGINS.*SMTP_FROM.*SMTP_HOST.*SMTP_USER and SMTP_PASS \(SES credentials\).*S3_BUCKET_NAME/
  );
});

test('production startup requires a Brevo API key instead of SMTP credentials for API delivery', () => {
  const apiConfig = {
    ...environment,
    nodeEnv: 'production',
    dataStore: 'dynamodb',
    clientOrigins: ['https://hotel.example.com'],
    aws: { region: 'ap-south-1' },
    dynamodb: { tableName: 'hotel-elara-main' },
    lex: { ...environment.lex, botId: 'test-bot-id', botAliasId: 'test-alias-id' },
    auth: { hmacSecret: 'a'.repeat(32) },
    email: { ...environment.email, provider: 'brevo-api', brevoApiKey: 'test-api-key' },
    smtp: { ...environment.smtp, provider: 'brevo-api', host: '', from: 'hotel@example.com', user: '', pass: '' },
    s3: { ...environment.s3, bucketName: 'hotel-elara-images' },
    cloudinary: { ...environment.cloudinary, cloudName: 'hotel', apiKey: 'key', apiSecret: 'secret' },
  };
  assert.doesNotThrow(() => validateProductionEnvironment(apiConfig));
  assert.throws(
    () => validateProductionEnvironment({
      ...apiConfig,
      email: { ...apiConfig.email, brevoApiKey: '' },
    }),
    /BREVO_API_KEY/
  );
});

test('non-production startup does not require production secrets or cloud configuration', () => {
  assert.doesNotThrow(() => validateProductionEnvironment({
    ...environment,
    nodeEnv: 'development',
    dataStore: 'memory',
  }));
});

test('admin authorization relies on the server-loaded account role', () => {
  let guestError;
  requireAdmin(
    { user: { role: 'GUEST' } },
    {},
    (error) => { guestError = error; }
  );
  assert.equal(guestError.status, 403);
  assert.equal(guestError.code, 'ADMIN_REQUIRED');

  let adminError;
  requireAdmin(
    { user: { role: 'ADMIN' } },
    {},
    (error) => { adminError = error; }
  );
  assert.equal(adminError, undefined);
});

test('admin login eligibility requires the database ADMIN role', () => {
  assert.equal(isAdminUser({ role: 'ADMIN' }), true);
  assert.equal(isAdminUser({ role: 'GUEST' }), false);
  assert.equal(isAdminUser({}), false);
});

test('public registration and profile updates reject role assignment', () => {
  assert.throws(() => registerSchema.parse({
    firstName: 'Guest',
    lastName: 'Example',
    email: 'guest@example.test',
    phoneNumber: '+919876543210',
    password: 'StrongPassword1!',
    role: 'ADMIN',
  }));
  assert.throws(() => profileSchema.parse({ role: 'ADMIN' }));
});

test('unauthenticated requests are rejected before repository access', async () => {
  let error;
  await requireAuth(
    { cookies: {} },
    {},
    (nextError) => { error = nextError; }
  );
  assert.equal(error.status, 401);
  assert.equal(error.code, 'AUTH_REQUIRED');
});

test('room image validation checks MIME, size, and file signature', () => {
  const jpeg = { mimetype: 'image/jpeg', size: 3, buffer: Buffer.from([0xff, 0xd8, 0xff]) };
  assert.equal(validateRoomImage(jpeg), true);

  assert.throws(
    () => validateRoomImage({ mimetype: 'image/svg+xml', size: 3, buffer: Buffer.from('svg') }),
    (error) => error.code === 'INVALID_IMAGE_TYPE'
  );
  assert.throws(
    () => validateRoomImage({ ...jpeg, buffer: Buffer.from('bad') }),
    (error) => error.code === 'INVALID_IMAGE_CONTENT'
  );
  assert.throws(
    () => validateRoomImage({ ...jpeg, buffer: Buffer.alloc(5242881), size: 5242881 }),
    (error) => error.code === 'IMAGE_TOO_LARGE'
  );
});
