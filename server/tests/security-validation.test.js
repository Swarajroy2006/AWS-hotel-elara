import test from 'node:test';
import assert from 'node:assert/strict';
import { isAdminUser, requireAdmin, requireAuth } from '../src/middleware/auth.js';
import { validateRoomImage } from '../src/services/s3-service.js';

test('admin authorization relies on a verified Cognito group claim', () => {
  let guestError;
  requireAdmin(
    { user: { 'cognito:groups': ['Guests'] } },
    {},
    (error) => { guestError = error; }
  );
  assert.equal(guestError.status, 403);
  assert.equal(guestError.code, 'ADMIN_REQUIRED');

  let adminError;
  requireAdmin(
    { user: { 'cognito:groups': ['Admins'] } },
    {},
    (error) => { adminError = error; }
  );
  assert.equal(adminError, undefined);
});

test('admin login eligibility requires membership in the configured Cognito group', () => {
  assert.equal(isAdminUser({ 'cognito:groups': ['Admins'] }), true);
  assert.equal(isAdminUser({ 'cognito:groups': ['Guests'] }), false);
  assert.equal(isAdminUser({}), false);
});

test('unauthenticated requests are rejected before Cognito configuration is checked', () => {
  let error;
  requireAuth(
    { get: () => undefined, cookies: {} },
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
