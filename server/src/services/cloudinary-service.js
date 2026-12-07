import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';
import { contentFolderForType, validateRoomImage } from './s3-service.js';

const PROFILE_FOLDER = 'hotel-elara/profile-photos';
const ROOM_IMAGE_FOLDER = 'hotel-elara/room-images';
const CONTENT_IMAGE_FOLDER = 'hotel-elara/content';
const URL_TTL_SECONDS = 20 * 60;

function assertConfigured(config = environment, client = cloudinary, purpose = 'Profile photo') {
  if (!config.cloudinary.cloudName || !config.cloudinary.apiKey || !config.cloudinary.apiSecret) {
    throw new AppError(503, `${purpose} storage is not configured.`, 'CLOUDINARY_NOT_CONFIGURED');
  }
  client.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
    secure: true,
  });
}

export function assertRoomImageCloudinaryConfigured() {
  assertConfigured(environment, cloudinary, 'Room image');
}

function providerError(message, code, cause) {
  const error = new AppError(503, message, code);
  error.cause = cause;
  return error;
}

export function profilePhotoPublicId(userId) {
  return `${PROFILE_FOLDER}/${userId}/${randomUUID()}`;
}

export function roomImagePublicId(roomId) {
  if (typeof roomId !== 'string' || !/^[A-Za-z0-9._-]{1,128}$/.test(roomId) || roomId.includes('..')) {
    throw new AppError(400, 'The room identifier is invalid.', 'INVALID_ASSET_OWNER');
  }
  return `${ROOM_IMAGE_FOLDER}/${roomId}/${randomUUID()}`;
}

export function contentImagePublicId(contentType, contentId) {
  const folder = contentFolderForType(contentType);
  if (
    typeof contentId !== 'string' ||
    !/^[A-Za-z0-9._-]{1,128}$/.test(contentId) ||
    contentId.includes('..')
  ) {
    throw new AppError(400, 'The content identifier is invalid.', 'INVALID_ASSET_OWNER');
  }
  return `${CONTENT_IMAGE_FOLDER}/${folder}/${contentId}/${randomUUID()}`;
}

export function privateProfilePhotoUrl(photo, { now = Date.now() } = {}) {
  if (!photo?.publicId || photo.deliveryType !== 'authenticated') return null;
  assertConfigured();
  const expiresAt = Math.floor(now / 1000) + URL_TTL_SECONDS;
  return cloudinary.utils.private_download_url(photo.publicId, photo.format || 'webp', {
    resource_type: 'image',
    type: 'authenticated',
    expires_at: expiresAt,
    secure: true,
  });
}

export async function uploadRoomImageToCloudinary(
  roomId,
  file,
  uploadedBy,
  { client = cloudinary, config = environment } = {}
) {
  assertConfigured(config, client, 'Room image');
  validateRoomImage(file, config);
  const publicId = roomImagePublicId(roomId);

  try {
    const result = await new Promise((resolve, reject) => {
      const stream = client.uploader.upload_stream({
        folder: `${ROOM_IMAGE_FOLDER}/${roomId}`,
        public_id: publicId.split('/').pop(),
        resource_type: 'image',
        type: 'upload',
        overwrite: false,
      }, (error, value) => (error ? reject(error) : resolve(value)));
      stream.end(file.buffer);
    });
    if (!result?.public_id || !result?.secure_url) {
      throw new Error('Cloudinary returned incomplete image metadata.');
    }

    const now = new Date().toISOString();
    return {
      assetId: result.asset_id || randomUUID(),
      key: result.public_id,
      publicId: result.public_id,
      provider: 'cloudinary',
      category: 'room-gallery',
      visibility: 'public',
      entityId: roomId,
      uploadedBy: uploadedBy || null,
      contentType: file.mimetype,
      size: result.bytes || file.buffer.length,
      format: result.format || null,
      width: result.width || null,
      height: result.height || null,
      url: result.secure_url,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    throw providerError('The room image could not be uploaded.', 'CLOUDINARY_UPLOAD_FAILED', error);
  }
}

export async function deleteRoomImageFromCloudinary(
  publicId,
  roomId,
  { client = cloudinary, config = environment } = {}
) {
  assertConfigured(config, client, 'Room image');
  const safeRoomId = String(roomId || '');
  const expectedPrefix = `${ROOM_IMAGE_FOLDER}/${safeRoomId}/`;
  if (
    typeof publicId !== 'string' ||
    !/^[A-Za-z0-9._-]{1,128}$/.test(safeRoomId) ||
    safeRoomId.includes('..') ||
    !publicId.startsWith(expectedPrefix) ||
    !/^[0-9a-f-]{36}$/.test(publicId.slice(expectedPrefix.length))
  ) {
    throw new AppError(400, 'The room image identifier is invalid.', 'INVALID_ASSET_KEY');
  }
  try {
    await client.uploader.destroy(publicId, {
      resource_type: 'image',
      type: 'upload',
      invalidate: true,
    });
  } catch (error) {
    throw providerError('The room image could not be deleted.', 'CLOUDINARY_DELETE_FAILED', error);
  }
}

export async function uploadContentImageToCloudinary(
  contentType,
  contentId,
  file,
  uploadedBy,
  { altText = '', client = cloudinary, config = environment } = {}
) {
  assertConfigured(config, client, 'Dining image');
  validateRoomImage(file, config);
  const publicId = contentImagePublicId(contentType, contentId);
  const folder = publicId.slice(0, publicId.lastIndexOf('/'));

  try {
    const result = await new Promise((resolve, reject) => {
      const stream = client.uploader.upload_stream({
        folder,
        public_id: publicId.slice(publicId.lastIndexOf('/') + 1),
        resource_type: 'image',
        type: 'upload',
        overwrite: false,
      }, (error, value) => (error ? reject(error) : resolve(value)));
      stream.end(file.buffer);
    });
    if (!result?.public_id || !result?.secure_url) {
      throw new Error('Cloudinary returned incomplete image metadata.');
    }

    const now = new Date().toISOString();
    return {
      assetId: result.asset_id || randomUUID(),
      key: result.public_id,
      publicId: result.public_id,
      provider: 'cloudinary',
      contentType: 'CONTENT_ASSET',
      ownerContentType: contentType,
      ownerContentId: contentId,
      mimeType: file.mimetype,
      size: result.bytes || file.buffer.length,
      width: result.width || null,
      height: result.height || null,
      format: result.format || null,
      altText: String(altText || '').trim().slice(0, 240),
      visibility: 'public',
      uploadedBy: uploadedBy || null,
      url: result.secure_url,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    throw providerError('The dining image could not be uploaded.', 'CLOUDINARY_UPLOAD_FAILED', error);
  }
}

export async function deleteContentImageFromCloudinary(
  publicId,
  contentType,
  contentId,
  { client = cloudinary, config = environment } = {}
) {
  assertConfigured(config, client, 'Dining image');
  const folder = contentFolderForType(contentType);
  const safeContentId = String(contentId || '');
  const expectedPrefix = `${CONTENT_IMAGE_FOLDER}/${folder}/${safeContentId}/`;
  if (
    !/^[A-Za-z0-9._-]{1,128}$/.test(safeContentId) ||
    safeContentId.includes('..') ||
    typeof publicId !== 'string' ||
    !publicId.startsWith(expectedPrefix) ||
    !/^[0-9a-f-]{36}$/.test(publicId.slice(expectedPrefix.length))
  ) {
    throw new AppError(400, 'The dining image identifier is invalid.', 'INVALID_ASSET_KEY');
  }
  try {
    await client.uploader.destroy(publicId, {
      resource_type: 'image',
      type: 'upload',
      invalidate: true,
    });
  } catch (error) {
    throw providerError('The dining image could not be deleted.', 'CLOUDINARY_DELETE_FAILED', error);
  }
}

export async function uploadProfilePhoto(buffer, { userId, formatHint } = {}) {
  assertConfigured();
  const publicId = profilePhotoPublicId(userId);
  try {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({
        public_id: publicId,
        upload_preset: environment.cloudinary.profilePhotoUploadPreset,
        resource_type: 'image',
        type: 'authenticated',
        overwrite: false,
        format: formatHint,
      }, (error, value) => (error ? reject(error) : resolve(value)));
      stream.end(buffer);
    });
    return {
      publicId: result.public_id,
      assetId: result.asset_id,
      resourceType: 'image',
      deliveryType: 'authenticated',
      format: result.format || formatHint,
      bytes: result.bytes,
      uploadedAt: new Date().toISOString(),
    };
  } catch (error) {
    throw providerError('The profile photo could not be uploaded.', 'CLOUDINARY_UPLOAD_FAILED', error);
  }
}

export async function deleteProfilePhoto(photo) {
  if (!photo?.publicId) return;
  assertConfigured();
  try {
    await cloudinary.uploader.destroy(photo.publicId, {
      resource_type: photo.resourceType || 'image',
      type: photo.deliveryType || 'authenticated',
      invalidate: true,
    });
  } catch (error) {
    throw providerError('The previous profile photo could not be removed.', 'CLOUDINARY_DELETE_FAILED', error);
  }
}

export { URL_TTL_SECONDS };
