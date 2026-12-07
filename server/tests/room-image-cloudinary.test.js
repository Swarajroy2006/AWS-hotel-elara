import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryRepository } from '../src/repositories/memory-repository.js';
import { addRoomImage, removeRoomImage } from '../src/services/hotel-service.js';
import {
  deleteRoomImageFromCloudinary,
  roomImagePublicId,
  uploadRoomImageToCloudinary,
} from '../src/services/cloudinary-service.js';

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
    originalname: 'room.jpg',
    mimetype: 'image/jpeg',
    buffer,
    size: buffer.length,
  };
}

test('room image uploads use a room-scoped public Cloudinary asset and return database metadata', async () => {
  let uploadOptions;
  let uploadedBuffer;
  const client = {
    config() {},
    uploader: {
      upload_stream(options, callback) {
        uploadOptions = options;
        return {
          end(buffer) {
            uploadedBuffer = buffer;
            callback(null, {
              asset_id: 'asset-1',
              public_id: `${options.folder}/${options.public_id}`,
              secure_url: 'https://res.cloudinary.com/hotel-elara/image/upload/room.jpg',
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

  const image = await uploadRoomImageToCloudinary('room-123', jpegFile(), 'admin-1', {
    client,
    config,
  });

  assert.equal(uploadOptions.folder, 'hotel-elara/room-images/room-123');
  assert.equal(uploadOptions.resource_type, 'image');
  assert.equal(uploadOptions.type, 'upload');
  assert.equal(uploadedBuffer.length, 4);
  assert.equal(image.provider, 'cloudinary');
  assert.equal(image.key, image.publicId);
  assert.equal(image.url, 'https://res.cloudinary.com/hotel-elara/image/upload/room.jpg');
  assert.equal(image.uploadedBy, 'admin-1');
});

test('room image uploads validate file content and fail clearly when Cloudinary is not configured', async () => {
  const client = { config() {}, uploader: { upload_stream() {} } };
  await assert.rejects(
    uploadRoomImageToCloudinary('room-123', { ...jpegFile(), buffer: Buffer.from('not image') }, 'admin-1', {
      client,
      config,
    }),
    (error) => error.code === 'INVALID_IMAGE_CONTENT'
  );
  await assert.rejects(
    uploadRoomImageToCloudinary('room-123', jpegFile(), 'admin-1', {
      client,
      config: { cloudinary: {}, s3: config.s3 },
    }),
    (error) => error.code === 'CLOUDINARY_NOT_CONFIGURED'
  );
});

test('room image metadata is persisted and its Cloudinary URL is returned with the room', async () => {
  const repository = new MemoryRepository();
  const [room] = await repository.listRooms();
  await repository.saveRoom(
    { ...room, mainImage: null, gallery: [], images: [] },
    { expectedUpdatedAt: room.updatedAt }
  );
  const publicId = roomImagePublicId(room.roomId);
  const uploaded = {
    assetId: 'asset-1',
    key: publicId,
    publicId,
    provider: 'cloudinary',
    url: 'https://res.cloudinary.com/hotel-elara/image/upload/room.jpg',
    category: 'room-gallery',
    visibility: 'public',
    entityId: room.roomId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const result = await addRoomImage(repository, room.roomId, jpegFile(), 'admin-1', {
    uploadImage: async () => uploaded,
  });
  const storedRoom = await repository.getRoom(room.roomId);

  assert.equal(storedRoom.images[0].url, uploaded.url);
  assert.equal(storedRoom.images[0].provider, 'cloudinary');
  assert.equal(result.mainImage, uploaded.url);
  assert.deepEqual(result.gallery, [uploaded.url]);
});

test('Cloudinary room images replace unavailable legacy S3 image paths in the public gallery', async () => {
  const repository = new MemoryRepository();
  const [room] = await repository.listRooms();
  const publicId = roomImagePublicId(room.roomId);
  const uploaded = {
    assetId: 'asset-1',
    key: publicId,
    publicId,
    provider: 'cloudinary',
    url: 'https://res.cloudinary.com/hotel-elara/image/upload/room.jpg',
    category: 'room-gallery',
    visibility: 'public',
    entityId: room.roomId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const result = await addRoomImage(repository, room.roomId, jpegFile(), 'admin-1', {
    uploadImage: async () => uploaded,
  });

  assert.equal(result.mainImage, uploaded.url);
  assert.deepEqual(result.gallery, [uploaded.url]);
});

test('Cloudinary deletion only accepts a public ID scoped to the room', async () => {
  const publicId = roomImagePublicId('room-123');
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

  await deleteRoomImageFromCloudinary(publicId, 'room-123', { client, config });
  assert.equal(deletedId, publicId);
  await assert.rejects(
    deleteRoomImageFromCloudinary(publicId, 'room-456', { client, config }),
    (error) => error.code === 'INVALID_ASSET_KEY'
  );
});

test('removing a Cloudinary room image deletes its database metadata and provider asset', async () => {
  const repository = new MemoryRepository();
  const [room] = await repository.listRooms();
  const publicId = roomImagePublicId(room.roomId);
  await repository.addRoomImage(room.roomId, {
    key: publicId,
    publicId,
    provider: 'cloudinary',
    url: 'https://res.cloudinary.com/hotel-elara/image/upload/room.jpg',
  });
  let deletedPublicId;

  const result = await removeRoomImage(repository, room.roomId, publicId, {
    assertCloudinaryConfigured() {},
    async deleteCloudinaryImage(id, targetRoomId) {
      deletedPublicId = id;
      assert.equal(targetRoomId, room.roomId);
    },
  });

  assert.equal(result.deleted, true);
  assert.equal(deletedPublicId, publicId);
  assert.equal((await repository.getRoom(room.roomId)).images.length, 0);
});
