import { randomUUID } from 'node:crypto';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { environment } from '../config/environment.js';
import { s3Client } from '../config/aws.config.js';
import { AppError } from '../utils/app-error.js';

const extensions = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

const publicCategories = new Set([
  'hotel',
  'rooms',
  'banners',
  'promotions',
  'restaurant',
  'facilities',
  'website',
  'logos',
]);

export function publicAssetCategoryForFilename(filename) {
  if (filename.startsWith('room-')) return 'rooms';
  if (filename.startsWith('facility-')) return 'facilities';
  if (filename.startsWith('dining-')) return 'restaurant';
  if (filename === 'hero-sanctuary.jpg' || filename === 'about-architecture.jpg') return 'hotel';
  return 'website';
}

export function assertS3Configured(config = environment) {
  if (!config.aws.region || !config.s3.bucketName) {
    throw new AppError(503, 'S3 asset storage is not configured.', 'S3_NOT_CONFIGURED');
  }
}

function hasValidImageSignature(buffer, contentType) {
  if (contentType === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (contentType === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    );
  }
  if (contentType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  if (contentType === 'image/avif') {
    return (
      buffer.length >= 16 &&
      buffer.toString('ascii', 4, 8) === 'ftyp' &&
      /avif|avis/.test(buffer.toString('ascii', 8, Math.min(buffer.length, 64)))
    );
  }
  return false;
}

export function sanitizeAssetFilename(filename = '') {
  const basename = String(filename).replace(/\\/g, '/').split('/').pop() || '';
  const sanitized = basename
    .normalize('NFKC')
    .replace(/[^A-Za-z0-9._-]/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  return sanitized || 'image';
}

export function generateAssetKey({ category, entityId, contentType, config = environment }) {
  const extension = extensions[contentType];
  if (!extension) {
    throw new AppError(400, 'Upload a JPEG, PNG, WebP, or AVIF image.', 'INVALID_IMAGE_TYPE');
  }
  if (category === 'room-gallery') {
    const safeEntityId = String(entityId || '');
    if (!/^[A-Za-z0-9._-]{1,128}$/.test(safeEntityId) || safeEntityId.includes('..')) {
      throw new AppError(400, 'The room identifier is invalid.', 'INVALID_ASSET_OWNER');
    }
    return `room-images/${safeEntityId}/${randomUUID()}.${extension}`;
  }
  if (!publicCategories.has(category)) {
    throw new AppError(400, 'The asset category is not supported.', 'INVALID_ASSET_CATEGORY');
  }
  if (!/^[a-z0-9-]+$/.test(config.s3.publicAssetPrefix)) {
    throw new AppError(503, 'The public S3 asset prefix is invalid.', 'S3_INVALID_CONFIGURATION');
  }
  const version = config.s3.publicAssetVersion;
  if (!/^[A-Za-z0-9._-]+$/.test(version) || version.includes('..')) {
    throw new AppError(503, 'The public S3 asset version is invalid.', 'S3_INVALID_CONFIGURATION');
  }
  return `${config.s3.publicAssetPrefix}/${category}/${version}/${randomUUID()}.${extension}`;
}

export function validateRoomImage(file, config = environment) {
  if (!file || !extensions[file.mimetype]) {
    throw new AppError(400, 'Upload a JPEG, PNG, WebP, or AVIF room image.', 'INVALID_IMAGE_TYPE');
  }
  if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new AppError(400, 'The uploaded image is empty or invalid.', 'INVALID_IMAGE_CONTENT');
  }
  const actualSize = file.buffer.length;
  if (actualSize > config.s3.uploadMaxBytes) {
    const maximumMegabytes = Math.max(1, Math.ceil(config.s3.uploadMaxBytes / 1048576));
    throw new AppError(413, `Room images must be ${maximumMegabytes} MB or smaller.`, 'IMAGE_TOO_LARGE');
  }
  if (file.size !== undefined && file.size !== actualSize) {
    throw new AppError(400, 'The uploaded image size is invalid.', 'INVALID_IMAGE_CONTENT');
  }
  if (!hasValidImageSignature(file.buffer, file.mimetype)) {
    throw new AppError(400, 'The uploaded file content does not match an allowed image type.', 'INVALID_IMAGE_CONTENT');
  }
  return true;
}

export async function uploadRoomImage(
  roomId,
  file,
  uploadedBy,
  { client = s3Client, config = environment } = {}
) {
  validateRoomImage(file, config);
  assertS3Configured(config);

  const key = generateAssetKey({
    category: 'room-gallery',
    entityId: roomId,
    contentType: file.mimetype,
    config,
  });
  const now = new Date().toISOString();
  const assetId = randomUUID();
  let result;
  try {
    result = await client.send(
      new PutObjectCommand({
        Bucket: config.s3.bucketName,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        ContentLength: file.buffer.length,
        ContentDisposition: 'inline',
        CacheControl: 'private, max-age=300',
        ServerSideEncryption: 'AES256',
        Metadata: {
          assetid: assetId,
          category: 'room-gallery',
          entityid: roomId,
          visibility: 'public',
          uploadedby: String(uploadedBy || 'unknown')
            .replace(/[^A-Za-z0-9._-]/g, '-')
            .slice(0, 100),
          originalname: sanitizeAssetFilename(file.originalname),
        },
      })
    );
  } catch (error) {
    const storageError = new AppError(503, 'The image could not be uploaded to S3.', 'S3_UPLOAD_FAILED');
    storageError.cause = error;
    throw storageError;
  }
  return {
    assetId,
    key,
    category: 'room-gallery',
    visibility: 'public',
    entityId: roomId,
    uploadedBy: uploadedBy || null,
    contentType: file.mimetype,
    size: file.buffer.length,
    etag: result?.ETag,
    createdAt: now,
    updatedAt: now,
  };
}

export async function deleteRoomImage(key, { client = s3Client, config = environment } = {}) {
  assertS3Configured(config);
  if (
    typeof key !== 'string' ||
    !/^room-images\/[A-Za-z0-9._-]+\/[^/\\]+$/.test(key) ||
    key.includes('..')
  ) {
    throw new AppError(400, 'The room image key is invalid.', 'INVALID_ASSET_KEY');
  }
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: config.s3.bucketName,
        Key: key,
      })
    );
  } catch (error) {
    const storageError = new AppError(503, 'The image could not be deleted from S3.', 'S3_DELETE_FAILED');
    storageError.cause = error;
    throw storageError;
  }
}

export async function getRoomImageUrl(
  image,
  { client = s3Client, config = environment, signer = getSignedUrl } = {}
) {
  if (!image?.key) return null;
  assertS3Configured(config);
  if (!/^room-images\/[A-Za-z0-9._-]+\/[^/\\]+$/.test(image.key) || image.key.includes('..')) {
    throw new AppError(400, 'The room image key is invalid.', 'INVALID_ASSET_KEY');
  }
  return signer(
    client,
    new GetObjectCommand({ Bucket: config.s3.bucketName, Key: image.key }),
    { expiresIn: config.s3.presignedUrlTtlSeconds }
  );
}

const CONTENT_TYPE_FOLDERS = {
  FACILITY: 'facilities',
  DINING_OVERVIEW: 'dining',
  DINING_ITEM: 'dining',
  GALLERY: 'gallery',
  TESTIMONIAL: 'testimonials',
  SETTINGS: 'settings',
};

export function contentFolderForType(contentType) {
  const folder = CONTENT_TYPE_FOLDERS[contentType];
  if (!folder) {
    throw new AppError(400, 'Unsupported editorial content type.', 'INVALID_CONTENT_TYPE');
  }
  return folder;
}

export function generateContentAssetKey({
  contentType,
  contentId,
  assetId = randomUUID(),
  contentTypeMime,
  config = environment,
}) {
  const extension = extensions[contentTypeMime];
  if (!extension) {
    throw new AppError(400, 'Upload a JPEG, PNG, WebP, or AVIF image.', 'INVALID_IMAGE_TYPE');
  }
  const folder = contentFolderForType(contentType);
  const safeContentId = String(contentId || '');
  if (!/^[A-Za-z0-9._-]{1,128}$/.test(safeContentId) || safeContentId.includes('..')) {
    throw new AppError(400, 'The content identifier is invalid.', 'INVALID_ASSET_OWNER');
  }
  if (!/^[a-z0-9-]+$/.test(config.s3.publicAssetPrefix)) {
    throw new AppError(503, 'The public S3 asset prefix is invalid.', 'S3_INVALID_CONFIGURATION');
  }
  return `${config.s3.publicAssetPrefix}/content/${folder}/${safeContentId}/${assetId}.${extension}`;
}

export async function uploadContentImage(
  contentType,
  contentId,
  file,
  uploadedBy,
  { altText = '', client = s3Client, config = environment } = {}
) {
  validateRoomImage(file, config);
  assertS3Configured(config);

  const assetId = randomUUID();
  const key = generateContentAssetKey({
    contentType,
    contentId,
    assetId,
    contentTypeMime: file.mimetype,
    config,
  });
  const now = new Date().toISOString();
  let result;
  try {
    result = await client.send(
      new PutObjectCommand({
        Bucket: config.s3.bucketName,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        ContentLength: file.buffer.length,
        ContentDisposition: 'inline',
        CacheControl: 'private, max-age=300',
        ServerSideEncryption: 'AES256',
        Metadata: {
          assetid: assetId,
          contenttype: contentType,
          contentid: contentId,
          visibility: 'public',
          uploadedby: String(uploadedBy || 'unknown')
            .replace(/[^A-Za-z0-9._-]/g, '-')
            .slice(0, 100),
          originalname: sanitizeAssetFilename(file.originalname),
        },
      })
    );
  } catch (error) {
    const storageError = new AppError(503, 'The image could not be uploaded to S3.', 'S3_UPLOAD_FAILED');
    storageError.cause = error;
    throw storageError;
  }

  return {
    assetId,
    key,
    contentType: 'CONTENT_ASSET',
    ownerContentType: contentType,
    ownerContentId: contentId,
    mimeType: file.mimetype,
    size: file.buffer.length,
    width: null,
    height: null,
    altText: String(altText || '').trim().slice(0, 240),
    visibility: 'public',
    uploadedBy: uploadedBy || null,
    etag: result?.ETag || null,
    createdAt: now,
    updatedAt: now,
  };
}

export async function deleteContentImage(key, { client = s3Client, config = environment } = {}) {
  assertS3Configured(config);
  const prefix = config.s3.publicAssetPrefix;
  const pattern = new RegExp(
    `^${prefix}/content/(facilities|dining|gallery|testimonials|settings)/[A-Za-z0-9._-]+/[^/\\\\]+$`
  );
  if (typeof key !== 'string' || !pattern.test(key) || key.includes('..')) {
    throw new AppError(400, 'The editorial image key is invalid.', 'INVALID_ASSET_KEY');
  }
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: config.s3.bucketName,
        Key: key,
      })
    );
  } catch (error) {
    const storageError = new AppError(503, 'The image could not be deleted from S3.', 'S3_DELETE_FAILED');
    storageError.cause = error;
    throw storageError;
  }
}

export async function getContentImageUrl(
  asset,
  { client = s3Client, config = environment, signer = getSignedUrl } = {}
) {
  if (!asset?.key) return null;
  if (asset.provider === 'cloudinary') {
    let url;
    try {
      url = new URL(asset.url);
    } catch {
      throw new AppError(400, 'The Cloudinary image URL is invalid.', 'INVALID_ASSET_URL');
    }
    if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com') {
      throw new AppError(400, 'The Cloudinary image URL is invalid.', 'INVALID_ASSET_URL');
    }
    return url.toString();
  }
  if (asset.key.startsWith('/images/')) {
    const match = asset.key.match(/^\/images\/([^/]+)$/);
    if (!match || !config.aws?.region || !config.s3?.bucketName) return asset.key;
    const filename = match[1];
    return getPublicAssetUrl(
      {
        category: publicAssetCategoryForFilename(filename),
        version: config.s3.publicAssetVersion,
        filename,
      },
      { client, config, signer }
    );
  }
  assertS3Configured(config);
  const prefix = config.s3.publicAssetPrefix;
  const pattern = new RegExp(
    `^${prefix}/content/(facilities|dining|gallery|testimonials|settings)/[A-Za-z0-9._-]+/[^/\\\\]+$`
  );
  if (!pattern.test(asset.key) || asset.key.includes('..')) {
    throw new AppError(400, 'The editorial image key is invalid.', 'INVALID_ASSET_KEY');
  }
  return signer(
    client,
    new GetObjectCommand({ Bucket: config.s3.bucketName, Key: asset.key }),
    { expiresIn: config.s3.presignedUrlTtlSeconds }
  );
}

export async function getPublicAssetUrl(
  { category, version, filename },
  { client = s3Client, config = environment, signer = getSignedUrl } = {}
) {
  if (
    !publicCategories.has(category) ||
    typeof version !== 'string' ||
    !/^[A-Za-z0-9._-]+$/.test(version) ||
    version.includes('..')
  ) {
    throw new AppError(404, 'The requested public asset does not exist.', 'ASSET_NOT_FOUND');
  }
  const safeFilename = sanitizeAssetFilename(filename);
  if (safeFilename !== filename || filename.includes('..')) {
    throw new AppError(404, 'The requested public asset does not exist.', 'ASSET_NOT_FOUND');
  }
  assertS3Configured(config);
  if (!/^[a-z0-9-]+$/.test(config.s3.publicAssetPrefix)) {
    throw new AppError(503, 'The public S3 asset prefix is invalid.', 'S3_INVALID_CONFIGURATION');
  }
  const key = `${config.s3.publicAssetPrefix}/${category}/${version}/${safeFilename}`;
  return signer(
    client,
    new GetObjectCommand({ Bucket: config.s3.bucketName, Key: key }),
    { expiresIn: config.s3.presignedUrlTtlSeconds }
  );
}

