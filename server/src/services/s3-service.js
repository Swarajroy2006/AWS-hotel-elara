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
};

function assertS3Configured() {
  if (!environment.aws.region || !environment.s3.bucketName) {
    throw new AppError(503, 'Room image storage is not configured.', 'S3_NOT_CONFIGURED');
  }
}

function hasValidImageSignature(buffer, contentType) {
  if (contentType === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (contentType === 'image/png') {
    return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (contentType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  return false;
}

export function validateRoomImage(file) {
  if (!file || !extensions[file.mimetype]) {
    throw new AppError(400, 'Upload a JPEG, PNG, or WebP room image.', 'INVALID_IMAGE_TYPE');
  }
  if (file.size > environment.s3.uploadMaxBytes) {
    const maximumMegabytes = Math.max(1, Math.floor(environment.s3.uploadMaxBytes / 1048576));
    throw new AppError(413, `Room images must be ${maximumMegabytes} MB or smaller.`, 'IMAGE_TOO_LARGE');
  }
  if (!hasValidImageSignature(file.buffer, file.mimetype)) {
    throw new AppError(400, 'The uploaded file content does not match an allowed image type.', 'INVALID_IMAGE_CONTENT');
  }
  return true;
}

export async function uploadRoomImage(roomId, file) {
  validateRoomImage(file);
  assertS3Configured();

  const key = `room-images/${roomId}/${randomUUID()}.${extensions[file.mimetype]}`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: environment.s3.bucketName,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
      ContentLength: file.size,
      ServerSideEncryption: 'AES256',
    })
  );
  return {
    key,
    contentType: file.mimetype,
    size: file.size,
    uploadedAt: new Date().toISOString(),
  };
}

export async function deleteRoomImage(key) {
  assertS3Configured();
  await s3Client.send(
    new DeleteObjectCommand({
      Bucket: environment.s3.bucketName,
      Key: key,
    })
  );
}

export async function getRoomImageUrl(image) {
  if (!image?.key) return null;
  assertS3Configured();
  return getSignedUrl(
    s3Client,
    new GetObjectCommand({ Bucket: environment.s3.bucketName, Key: image.key }),
    { expiresIn: 900 }
  );
}

