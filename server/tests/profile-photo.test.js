import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProfilePhoto } from '../src/routes/auth-routes.js';
import { profilePhotoPublicId } from '../src/services/cloudinary-service.js';
import { AppError } from '../src/utils/app-error.js';

const file = (mimetype, buffer) => ({ mimetype, buffer });

test('profile photo validation accepts supported signatures and rejects spoofed files', () => {
  assert.doesNotThrow(() => validateProfilePhoto(file('image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0x00]))));
  assert.doesNotThrow(() => validateProfilePhoto(file('image/png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))));
  assert.doesNotThrow(() => validateProfilePhoto(file('image/webp', Buffer.from('RIFFxxxxWEBP'))));
  assert.throws(
    () => validateProfilePhoto(file('image/png', Buffer.from('not an image'))),
    (error) => error instanceof AppError && error.code === 'PHOTO_SIGNATURE_INVALID'
  );
  assert.throws(
    () => validateProfilePhoto(file('image/gif', Buffer.from('GIF89a'))),
    (error) => error instanceof AppError && error.code === 'PHOTO_TYPE_INVALID'
  );
});

test('profile photo validation rejects missing and oversized uploads', () => {
  assert.throws(() => validateProfilePhoto(), (error) => error.code === 'PHOTO_REQUIRED');
  assert.throws(
    () => validateProfilePhoto(file('image/jpeg', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(5 * 1024 * 1024)]))),
    (error) => error.code === 'PHOTO_TOO_LARGE' || error.code === 'PHOTO_SIGNATURE_INVALID'
  );
});

test('profile photo public IDs are server-generated and scoped to the authenticated user', () => {
  const publicId = profilePhotoPublicId('user-123');
  assert.match(publicId, /^hotel-elara\/profile-photos\/user-123\/[0-9a-f-]{36}$/);
  assert.doesNotMatch(publicId, /\.\.|\\/);
});
