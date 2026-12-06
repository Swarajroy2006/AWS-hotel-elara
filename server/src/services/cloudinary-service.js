import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';

const PROFILE_FOLDER = 'hotel-elara/profile-photos';
const URL_TTL_SECONDS = 20 * 60;
let configured = false;

function assertConfigured() {
  if (!environment.cloudinary.cloudName || !environment.cloudinary.apiKey || !environment.cloudinary.apiSecret) {
    throw new AppError(503, 'Profile photo storage is not configured.', 'CLOUDINARY_NOT_CONFIGURED');
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: environment.cloudinary.cloudName,
      api_key: environment.cloudinary.apiKey,
      api_secret: environment.cloudinary.apiSecret,
      secure: true,
    });
    configured = true;
  }
}

function providerError(message, code, cause) {
  const error = new AppError(503, message, code);
  error.cause = cause;
  return error;
}

export function profilePhotoPublicId(userId) {
  return `${PROFILE_FOLDER}/${userId}/${randomUUID()}`;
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
