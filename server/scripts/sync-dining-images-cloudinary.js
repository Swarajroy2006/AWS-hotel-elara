import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { environment } from '../src/config/environment.js';
import {
  DEVELOPMENT_DINING_ITEMS,
  DEVELOPMENT_DINING_OVERVIEW,
} from '../src/data/development-content.js';
import { createRepository } from '../src/repositories/index.js';
import {
  deleteContentImageFromCloudinary,
  uploadContentImageToCloudinary,
} from '../src/services/cloudinary-service.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const imagesDirectory = path.resolve(scriptDirectory, '../../client/src/assets/images');
const contentTypes = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.avif', 'image/avif'],
]);

const diningRecords = [
  ...DEVELOPMENT_DINING_OVERVIEW,
  ...DEVELOPMENT_DINING_ITEMS,
].map(({ contentType, contentId }) => ({ contentType, contentId }));

function isDryRun() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--apply')) {
    throw new Error('Use --apply to upload dining images and update content records; otherwise the script is a dry run.');
  }
  return !args.includes('--apply');
}

function legacyDiningImageFilename(asset) {
  if (asset?.provider === 'cloudinary' || typeof asset?.key !== 'string') return null;
  const match = asset.key.match(/^\/images\/(dining-[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp|avif))$/i);
  return match?.[1] || null;
}

function getImageReplacements(item) {
  const replacements = [];
  const addReplacement = (asset, field, index) => {
    const filename = legacyDiningImageFilename(asset);
    if (filename) replacements.push({ asset, field, index, filename });
  };

  if (item.contentType === 'DINING_OVERVIEW') {
    addReplacement(item.heroImageAsset, 'heroImageAsset');
    (item.secondaryImageAssets || []).forEach((asset, index) => {
      addReplacement(asset, 'secondaryImageAssets', index);
    });
  } else if (item.contentType === 'DINING_ITEM') {
    addReplacement(item.imageAsset, 'imageAsset');
  }
  return replacements;
}

export async function planDiningImageMigration(repository) {
  const plan = [];
  for (const identity of diningRecords) {
    const item = await repository.getContent(identity.contentType, identity.contentId);
    if (!item) {
      throw new Error(`Dining content ${identity.contentId} is missing; migrate dining content before its photos.`);
    }

    const replacements = getImageReplacements(item);
    for (const replacement of replacements) {
      if (!contentTypes.has(path.extname(replacement.filename).toLowerCase())) {
        throw new Error(`Unsupported dining image type: ${replacement.filename}`);
      }
      try {
        await readFile(path.join(imagesDirectory, replacement.filename));
      } catch (error) {
        if (error.code === 'ENOENT') {
          throw new Error(`Dining content ${item.contentId} references missing image ${replacement.filename}.`, { cause: error });
        }
        throw error;
      }
    }
    if (replacements.length) plan.push({ item, replacements });
  }
  return plan;
}

export async function syncDiningImageRecord(
  repository,
  { contentType, contentId },
  { uploadImage = uploadContentImageToCloudinary, deleteImage = deleteContentImageFromCloudinary } = {}
) {
  const current = await repository.getContent(contentType, contentId);
  if (!current) {
    throw new Error(`Dining content ${contentId} no longer exists.`);
  }

  const replacements = getImageReplacements(current);
  if (!replacements.length) return { uploaded: 0, unchanged: true, cleanupFailures: 0 };

  const uploadedAssets = [];
  const updated = { ...current };
  try {
    for (const replacement of replacements) {
      const buffer = await readFile(path.join(imagesDirectory, replacement.filename));
      const file = {
        originalname: replacement.filename,
        mimetype: contentTypes.get(path.extname(replacement.filename).toLowerCase()),
        buffer,
        size: buffer.length,
      };
      const asset = await uploadImage(
        contentType,
        contentId,
        file,
        'dining-image-migration',
        { altText: replacement.asset.altText || '' }
      );
      asset.sourceAssetFilename = replacement.filename;
      uploadedAssets.push(asset);
      if (replacement.field === 'secondaryImageAssets') {
        updated.secondaryImageAssets = [...(updated.secondaryImageAssets || [])];
        updated.secondaryImageAssets[replacement.index] = asset;
      } else {
        updated[replacement.field] = asset;
      }
    }

    for (const asset of uploadedAssets) {
      await repository.saveContentAsset(asset);
    }
    updated.version = (current.version ?? 1) + 1;
    updated.updatedAt = new Date().toISOString();
    updated.updatedBy = 'dining-image-migration';
    await repository.updateContent(updated, {
      expectedVersion: current.version,
      previousSlug: current.slug,
    });
  } catch (error) {
    for (const asset of uploadedAssets) {
      try {
        await repository.deleteContentAsset(asset.assetId);
        await deleteImage(asset.publicId, contentType, contentId);
      } catch (cleanupError) {
        console.error(`Could not clean up Cloudinary image ${asset.publicId}:`, cleanupError.message);
      }
    }
    throw error;
  }

  let cleanupFailures = 0;
  for (const replacement of replacements) {
    if (!replacement.asset.assetId) continue;
    try {
      await repository.deleteContentAsset(replacement.asset.assetId);
    } catch (error) {
      cleanupFailures += 1;
      console.error(`Could not remove legacy dining asset ${replacement.asset.assetId}:`, error.message);
    }
  }
  return { uploaded: uploadedAssets.length, unchanged: false, cleanupFailures };
}

async function main() {
  const dryRun = isDryRun();
  if (environment.dataStore !== 'dynamodb') {
    throw new Error('Set DATA_STORE=dynamodb to update persistent dining records.');
  }

  const repository = createRepository({ seedContent: false });
  const plan = await planDiningImageMigration(repository);
  const imageCount = plan.reduce((count, item) => count + item.replacements.length, 0);
  console.info(`${dryRun ? 'Dry run' : 'Uploading'} ${imageCount} dining images across ${plan.length} content records.`);
  if (dryRun) {
    for (const { item, replacements } of plan) {
      console.info(`${item.contentId}: ${replacements.map(({ filename }) => filename).join(', ')}`);
    }
    return;
  }

  const summary = { uploaded: 0, unchanged: 0, failed: 0, cleanupFailures: 0 };
  for (const { item } of plan) {
    try {
      const result = await syncDiningImageRecord(repository, item);
      summary.uploaded += result.uploaded;
      summary.unchanged += Number(result.unchanged);
      summary.cleanupFailures += result.cleanupFailures;
      console.info(`Updated dining photos for ${item.contentId}.`);
    } catch (error) {
      summary.failed += 1;
      console.error(`Could not update dining photos for ${item.contentId}:`, error.message);
    }
  }
  console.info('Dining image sync completed.', summary);
  if (summary.failed || summary.cleanupFailures) process.exitCode = 1;
}

if (process.argv[1]?.endsWith('sync-dining-images-cloudinary.js')) {
  main().catch((error) => {
    console.error('Dining image sync failed:', error.message);
    process.exitCode = 1;
  });
}
