import test from 'node:test';
import assert from 'node:assert/strict';
import { isAdminUser, requireAdmin, requireAuth } from '../src/middleware/auth.js';
import { validateRoomImage } from '../src/services/s3-service.js';
import { profileSchema, registerSchema } from '../src/validators/schemas.js';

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
    () => validateRoomImage({ ...jpeg, size: 5242881 }),
    (error) => error.code === 'IMAGE_TOO_LARGE'
  );
});
