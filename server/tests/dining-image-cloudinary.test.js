import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryRepository } from '../src/repositories/memory-repository.js';
import {
  contentImagePublicId,
  deleteContentImageFromCloudinary,
  uploadContentImageToCloudinary,
} from '../src/services/cloudinary-service.js';
import {
  projectContentItem,
  uploadAndAttachContentAsset,
} from '../src/services/content-service.js';
import {
  planDiningImageMigration,
  syncDiningImageRecord,
} from '../scripts/sync-dining-images-cloudinary.js';

const config = {
  cloudinary: {
    cloudName: 'hotel-elara',
    apiKey: 'test-key',
    apiSecret: 'test-secret',
  },
  s3: { uploadMaxBytes: 64 },
};

function jpegFile() {
  const buffer = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
  return {
    originalname: 'menu.jpg',
    mimetype: 'image/jpeg',
    buffer,
    size: buffer.length,
  };
}

test('dining content image uploads return scoped Cloudinary metadata', async () => {
  let uploadOptions;
  const client = {
    config() {},
    uploader: {
      upload_stream(options, callback) {
        uploadOptions = options;
        return {
          end() {
            callback(null, {
              asset_id: 'asset-1',
              public_id: `${options.folder}/${options.public_id}`,
              secure_url: 'https://res.cloudinary.com/hotel-elara/image/upload/menu.jpg',
              bytes: 4,
              format: 'jpg',
              width: 800,
              height: 600,
            });
          },
        };
      },
    },
  };

  const asset = await uploadContentImageToCloudinary(
    'DINING_ITEM',
    'sea-bass',
    jpegFile(),
    'admin-1',
    { client, config, altText: 'Roasted sea bass' }
  );

  assert.equal(uploadOptions.folder, 'hotel-elara/content/dining/sea-bass');
  assert.equal(uploadOptions.resource_type, 'image');
  assert.equal(asset.provider, 'cloudinary');
  assert.equal(asset.ownerContentType, 'DINING_ITEM');
  assert.equal(asset.ownerContentId, 'sea-bass');
  assert.equal(asset.altText, 'Roasted sea bass');
  assert.equal(asset.url, 'https://res.cloudinary.com/hotel-elara/image/upload/menu.jpg');
});

test('dining Cloudinary deletion validates the content owner', async () => {
  const publicId = contentImagePublicId('DINING_ITEM', 'sea-bass');
  let deletedId;
  const client = {
    config() {},
    uploader: {
      async destroy(id, options) {
        deletedId = id;
        assert.deepEqual(options, {
          resource_type: 'image',
          type: 'upload',
          invalidate: true,
        });
      },
    },
  };

  await deleteContentImageFromCloudinary(publicId, 'DINING_ITEM', 'sea-bass', {
    client,
    config,
  });
  assert.equal(deletedId, publicId);
  await assert.rejects(
    deleteContentImageFromCloudinary(publicId, 'DINING_ITEM', 'other-dish', { client, config }),
    (error) => error.code === 'INVALID_ASSET_KEY'
  );
});

test('dining admin uploads attach and project Cloudinary photos', async () => {
  const repository = new MemoryRepository({ seedContent: true });
  const publicId = contentImagePublicId('DINING_ITEM', 'smoked-trout-tartine');
  const uploadDiningImage = async (_type, _id, _file, _actor, { altText }) => ({
    assetId: 'cloudinary-asset',
    key: publicId,
    publicId,
    provider: 'cloudinary',
    ownerContentType: 'DINING_ITEM',
    ownerContentId: 'smoked-trout-tartine',
    mimeType: 'image/jpeg',
    size: 4,
    altText,
    visibility: 'public',
    url: 'https://res.cloudinary.com/hotel-elara/image/upload/menu.jpg',
  });

  const result = await uploadAndAttachContentAsset(repository, {
    rawType: 'DINING_ITEM',
    contentId: 'smoked-trout-tartine',
    file: jpegFile(),
    altText: 'Smoked trout tartine',
    field: 'image',
    actorUserId: 'admin-1',
  }, { uploadDiningImage });

  assert.equal(result.item.image, 'https://res.cloudinary.com/hotel-elara/image/upload/menu.jpg');
  assert.equal(result.item.imageAsset.url, result.item.image);
  assert.equal((await repository.getContentAsset('cloudinary-asset')).provider, 'cloudinary');
});

test('legacy dining photo migration plans bundled assets and updates them idempotently', async () => {
  const repository = new MemoryRepository({ seedContent: true });
  const plan = await planDiningImageMigration(repository);

  assert.equal(plan.length, 8);
  assert.equal(plan.reduce((count, item) => count + item.replacements.length, 0), 10);

  const original = await repository.getContent('DINING_ITEM', 'smoked-trout-tartine');
  const uploadImage = async (_type, contentId, file) => ({
    assetId: `cloud-${contentId}`,
    key: `hotel-elara/content/dining/${contentId}/123e4567-e89b-12d3-a456-426614174000`,
    publicId: `hotel-elara/content/dining/${contentId}/123e4567-e89b-12d3-a456-426614174000`,
    provider: 'cloudinary',
    url: `https://res.cloudinary.com/hotel-elara/image/upload/${file.originalname}`,
    altText: 'Menu photo',
  });
  const identity = { contentType: 'DINING_ITEM', contentId: 'smoked-trout-tartine' };

  const migrated = await syncDiningImageRecord(repository, identity, { uploadImage });
  const updated = await repository.getContent(identity.contentType, identity.contentId);
  const unchanged = await syncDiningImageRecord(repository, identity, { uploadImage });

  assert.equal(migrated.uploaded, 1);
  assert.equal(updated.imageAsset.provider, 'cloudinary');
  assert.equal(updated.imageAsset.sourceAssetFilename, 'dining-dish-2.jpg');
  assert.equal(await repository.getContentAsset(original.imageAsset.assetId), null);
  assert.equal(unchanged.unchanged, true);

  const projected = await projectContentItem(updated);
  assert.equal(projected.image, updated.imageAsset.url);
});
