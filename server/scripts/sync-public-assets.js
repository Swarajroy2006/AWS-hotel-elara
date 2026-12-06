import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { environment } from '../src/config/environment.js';
import { s3Client } from '../src/config/aws.config.js';
import { publicAssetCategoryForFilename } from '../src/services/s3-service.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const imagesDirectory = path.resolve(scriptDirectory, '../../client/src/assets/images');
const contentTypes = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.avif', 'image/avif'],
]);

function isMissingObject(error) {
  return error?.name === 'NotFound' || error?.name === 'NoSuchKey' || error?.$metadata?.httpStatusCode === 404;
}

async function uploadAsset(filename) {
  const contentType = contentTypes.get(path.extname(filename).toLowerCase());
  if (!contentType) return 'skipped';

  const file = await readFile(path.join(imagesDirectory, filename));
  const sha256 = createHash('sha256').update(file).digest('hex');
  const category = publicAssetCategoryForFilename(filename);
  const key = `${environment.s3.publicAssetPrefix}/${category}/${environment.s3.publicAssetVersion}/${filename}`;

  try {
    const existing = await s3Client.send(
      new HeadObjectCommand({ Bucket: environment.s3.bucketName, Key: key })
    );
    if (existing.Metadata?.sha256 === sha256) return 'unchanged';
    throw new Error(
      `S3 key ${key} already exists with different content. Set a new S3_PUBLIC_ASSET_VERSION before syncing.`
    );
  } catch (error) {
    if (!isMissingObject(error)) throw error;
  }

  await s3Client.send(
    new PutObjectCommand({
      Bucket: environment.s3.bucketName,
      Key: key,
      Body: file,
      ContentLength: file.length,
      ContentType: contentType,
      ContentDisposition: 'inline',
      CacheControl: 'public, max-age=31536000, immutable',
      ServerSideEncryption: 'AES256',
      IfNoneMatch: '*',
      Metadata: { sha256, category, visibility: 'public' },
    })
  );
  return 'uploaded';
}

if (!environment.aws.region || !environment.s3.bucketName) {
  throw new Error('Set AWS_REGION and S3_BUCKET_NAME in the server environment before syncing assets.');
}
if (!/^[a-z0-9-]+$/.test(environment.s3.publicAssetPrefix)) {
  throw new Error('S3_PUBLIC_ASSET_PREFIX must be a single lowercase path segment.');
}
if (!/^[A-Za-z0-9._-]+$/.test(environment.s3.publicAssetVersion) || environment.s3.publicAssetVersion.includes('..')) {
  throw new Error('S3_PUBLIC_ASSET_VERSION must be a safe, single path segment.');
}

const filenames = (await readdir(imagesDirectory, { withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => entry.name)
  .sort();
const summary = { uploaded: 0, unchanged: 0, skipped: 0 };

for (const filename of filenames) {
  const result = await uploadAsset(filename);
  summary[result] += 1;
  if (result !== 'skipped') {
    console.info(`${result}: ${publicAssetCategoryForFilename(filename)}/${filename}`);
  }
}

console.info('Public asset sync completed.', summary);
