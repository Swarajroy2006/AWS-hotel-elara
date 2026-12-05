import test from 'node:test';
import assert from 'node:assert/strict';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import {
  deleteRoomImage,
  generateAssetKey,
  getPublicAssetUrl,
  getRoomImageUrl,
  publicAssetCategoryForFilename,
  sanitizeAssetFilename,
  uploadRoomImage,
  validateRoomImage,
} from '../src/services/s3-service.js';

const config = {
  aws: { region: 'ap-south-1' },
  s3: {
    bucketName: 'hotel-elara-assets',
    uploadMaxBytes: 64,
    publicAssetPrefix: 'public',
    publicAssetVersion: 'v1',
    presignedUrlTtlSeconds: 300,
  },
};

function jpegFile() {
  return {
    originalname: '../../room photo.jpg',
    mimetype: 'image/jpeg',
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]),
    size: 4,
  };
}

test('asset keys are unique and reject unsafe owner identifiers', () => {
  const firstKey = generateAssetKey({
    category: 'room-gallery',
    entityId: 'room-123',
    contentType: 'image/jpeg',
  });
  const secondKey = generateAssetKey({
    category: 'room-gallery',
    entityId: 'room-123',
    contentType: 'image/jpeg',
  });
  assert.notEqual(firstKey, secondKey);
  assert.match(firstKey, /^room-images\/room-123\/[0-9a-f-]+\.jpg$/);
  assert.throws(
    () => generateAssetKey({ category: 'room-gallery', entityId: '../private', contentType: 'image/jpeg' }),
    (error) => error.code === 'INVALID_ASSET_OWNER'
  );
  assert.throws(
    () => generateAssetKey({ category: 'private', contentType: 'image/jpeg' }),
    (error) => error.code === 'INVALID_ASSET_CATEGORY'
  );
  const publicKey = generateAssetKey({
    category: 'hotel',
    contentType: 'image/jpeg',
    config,
  });
  assert.match(publicKey, /^public\/hotel\/v1\/[0-9a-f-]+\.jpg$/);
  assert.equal(publicAssetCategoryForFilename('room-elara-suite.jpg'), 'rooms');
  assert.equal(publicAssetCategoryForFilename('facility-pool.jpg'), 'facilities');
  assert.equal(publicAssetCategoryForFilename('dining-interior.jpg'), 'restaurant');
  assert.equal(publicAssetCategoryForFilename('hero-sanctuary.jpg'), 'hotel');
});

test('image validation matches supported MIME types to their signatures and configured size', () => {
  const validAvif = Buffer.alloc(20);
  validAvif.writeUInt32BE(16, 0);
  validAvif.write('ftyp', 4);
  validAvif.write('avif', 8);

  assert.equal(validateRoomImage(jpegFile(), config), true);
  assert.equal(
    validateRoomImage({
      mimetype: 'image/png',
      buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      size: 8,
    }, config),
    true
  );
  assert.equal(
    validateRoomImage({
      mimetype: 'image/webp',
      buffer: Buffer.from('RIFF0000WEBP'),
      size: 12,
    }, config),
    true
  );
  assert.equal(
    validateRoomImage({ mimetype: 'image/avif', buffer: validAvif, size: validAvif.length }, config),
    true
  );
  assert.throws(
    () => validateRoomImage({ ...jpegFile(), mimetype: 'image/svg+xml' }, config),
    (error) => error.code === 'INVALID_IMAGE_TYPE'
  );
  assert.throws(
    () => validateRoomImage({ ...jpegFile(), buffer: Buffer.from('not an image') }, config),
    (error) => error.code === 'INVALID_IMAGE_CONTENT'
  );
  assert.throws(
    () => validateRoomImage({ ...jpegFile(), buffer: Buffer.alloc(65), size: 65 }, config),
    (error) => error.code === 'IMAGE_TOO_LARGE'
  );
});

test('asset filename sanitization strips path components and unsafe characters', () => {
  const filename = sanitizeAssetFilename('../../holiday photo.jpg');
  assert.equal(filename.includes('/'), false);
  assert.equal(filename.includes(' '), false);
  assert.equal(filename.endsWith('.jpg'), true);
});

test('room image upload stores canonical metadata and reports S3 errors', async () => {
  let command;
  const uploaded = await uploadRoomImage('room-123', jpegFile(), 'admin-1', {
    config,
    client: {
      async send(input) {
        command = input;
        return { ETag: '"etag-value"' };
      },
    },
  });

  assert.ok(command instanceof PutObjectCommand);
  assert.equal(command.input.Bucket, config.s3.bucketName);
  assert.equal(command.input.ServerSideEncryption, 'AES256');
  assert.equal(command.input.ContentLength, 4);
  assert.equal(command.input.CacheControl, 'private, max-age=300');
  assert.equal(command.input.Metadata.assetid, uploaded.assetId);
  assert.equal(command.input.Metadata.originalname, 'room-photo.jpg');
  assert.equal(uploaded.key.startsWith('room-images/room-123/'), true);
  assert.equal(uploaded.category, 'room-gallery');
  assert.equal(uploaded.visibility, 'public');
  assert.equal(uploaded.uploadedBy, 'admin-1');
  assert.equal(uploaded.etag, '"etag-value"');

  await assert.rejects(
    uploadRoomImage('room-123', jpegFile(), 'admin-1', {
      config,
      client: { async send() { throw new Error('S3 unavailable'); } },
    }),
    (error) => error.code === 'S3_UPLOAD_FAILED' && error.cause.message === 'S3 unavailable'
  );
});

test('room and public asset URLs are signed with a short TTL and private keys are refused', async () => {
  const signedCommands = [];
  const signer = async (_client, command, options) => {
    signedCommands.push({ command, options });
    return 'https://s3.example.test/signed';
  };
  const roomUrl = await getRoomImageUrl(
    { key: 'room-images/room-123/asset.jpg' },
    { config, client: {}, signer }
  );
  const publicUrl = await getPublicAssetUrl(
    { category: 'hotel', version: 'v1', filename: 'hero.jpg' },
    { config, client: {}, signer }
  );

  assert.equal(roomUrl, 'https://s3.example.test/signed');
  assert.equal(publicUrl, 'https://s3.example.test/signed');
  assert.ok(signedCommands[0].command instanceof GetObjectCommand);
  assert.equal(signedCommands[0].command.input.Key, 'room-images/room-123/asset.jpg');
  assert.equal(signedCommands[1].command.input.Key, 'public/hotel/v1/hero.jpg');
  assert.equal(signedCommands[0].options.expiresIn, 300);
  await assert.rejects(
    getPublicAssetUrl(
      { category: 'private', version: 'v1', filename: 'booking.pdf' },
      { config, client: {}, signer }
    ),
    (error) => error.code === 'ASSET_NOT_FOUND'
  );
  await assert.rejects(
    getPublicAssetUrl(
      { category: 'hotel', version: 'v1', filename: '../secret.jpg' },
      { config, client: {}, signer }
    ),
    (error) => error.code === 'ASSET_NOT_FOUND'
  );
  await assert.rejects(
    getRoomImageUrl({ key: 'private/booking/document.pdf' }, { config, client: {}, signer }),
    (error) => error.code === 'INVALID_ASSET_KEY'
  );
});

test('S3 operations fail explicitly when configuration is absent and delete errors are surfaced', async () => {
  const missingConfig = {
    ...config,
    aws: { region: '' },
    s3: { ...config.s3, bucketName: '' },
  };
  await assert.rejects(
    uploadRoomImage('room-123', jpegFile(), 'admin-1', { config: missingConfig, client: { send() {} } }),
    (error) => error.code === 'S3_NOT_CONFIGURED'
  );
  await assert.rejects(
    deleteRoomImage('room-images/room-123/image.jpg', {
      config,
      client: {
        async send(command) {
          assert.ok(command instanceof DeleteObjectCommand);
          throw new Error('Access denied');
        },
      },
    }),
    (error) => error.code === 'S3_DELETE_FAILED' && error.cause.message === 'Access denied'
  );
});
