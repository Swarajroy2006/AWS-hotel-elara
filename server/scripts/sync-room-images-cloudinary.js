import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { environment } from '../src/config/environment.js';
import { createRepository } from '../src/repositories/index.js';
import {
  deleteRoomImageFromCloudinary,
  uploadRoomImageToCloudinary,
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

function roomImageFilename(source) {
  if (typeof source !== 'string') return null;
  const match = source.match(/^\/images\/(room-[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp|avif))$/i);
  return match?.[1] || null;
}

function isDryRun() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--apply')) {
    throw new Error('Use --apply to upload images and update room records; otherwise the script is a dry run.');
  }
  return !args.includes('--apply');
}

async function createPlan(rooms) {
  const plan = [];
  for (const room of rooms) {
    if (room.status !== 'ACTIVE') continue;
    const storedImages = room.images || [];
    if (storedImages.some((image) => !image.sourceAssetFilename)) continue;
    const filenames = [...new Set(
      [room.mainImage, ...(room.gallery || [])]
        .map(roomImageFilename)
        .filter(Boolean)
    )];
    const missingFiles = [];
    for (const filename of filenames) {
      if (!contentTypes.has(path.extname(filename).toLowerCase())) continue;
      try {
        await readFile(path.join(imagesDirectory, filename));
      } catch (error) {
        if (error.code === 'ENOENT') {
          missingFiles.push(filename);
          continue;
        }
        throw error;
      }
    }
    if (missingFiles.length) {
      throw new Error(`Room ${room.roomId} references missing local images: ${missingFiles.join(', ')}`);
    }
    const uploaded = new Set(storedImages.map((image) => image.sourceAssetFilename).filter(Boolean));
    const remaining = filenames.filter((filename) => !uploaded.has(filename));
    if (remaining.length) plan.push({ room, filenames: remaining });
  }
  return plan;
}

async function migrateRoomImage(repository, room, filename) {
  const latestRoom = await repository.getRoom(room.roomId);
  if (!latestRoom || latestRoom.status !== 'ACTIVE') {
    throw new Error(`Room ${room.roomId} is no longer active.`);
  }
  if ((latestRoom.images || []).some((image) => !image.sourceAssetFilename)) {
    return 'skipped';
  }
  if ((latestRoom.images || []).some((image) => image.sourceAssetFilename === filename)) {
    return 'unchanged';
  }

  const fileBuffer = await readFile(path.join(imagesDirectory, filename));
  const file = {
    originalname: filename,
    mimetype: contentTypes.get(path.extname(filename).toLowerCase()),
    buffer: fileBuffer,
    size: fileBuffer.length,
  };
  const image = await uploadRoomImageToCloudinary(room.roomId, file, 'room-image-migration');
  image.sourceAssetFilename = filename;
  try {
    await repository.addRoomImage(room.roomId, image);
    return 'uploaded';
  } catch (error) {
    try {
      await deleteRoomImageFromCloudinary(image.publicId, room.roomId);
    } catch (cleanupError) {
      console.error(`Could not clean up Cloudinary image ${image.publicId}:`, cleanupError.message);
    }
    throw error;
  }
}

async function main() {
  const dryRun = isDryRun();
  if (environment.dataStore !== 'dynamodb') {
    throw new Error('Set DATA_STORE=dynamodb to update persistent room records.');
  }
  const repository = createRepository();
  const rooms = await repository.listRooms();
  const plan = await createPlan(rooms);
  const imageCount = plan.reduce((count, item) => count + item.filenames.length, 0);

  console.info(`${dryRun ? 'Dry run' : 'Uploading'} ${imageCount} room images across ${plan.length} rooms.`);
  if (dryRun) {
    for (const item of plan) {
      console.info(`${item.room.roomId}: ${item.filenames.join(', ')}`);
    }
    return;
  }

  const summary = { uploaded: 0, unchanged: 0, skipped: 0 };
  for (const { room, filenames } of plan) {
    for (const filename of filenames) {
      const result = await migrateRoomImage(repository, room, filename);
      summary[result] += 1;
      if (result === 'uploaded') console.info(`Uploaded ${filename} for ${room.roomId}.`);
    }
  }
  console.info('Room image sync completed.', summary);
}

main().catch((error) => {
  console.error('Room image sync failed:', error.message);
  process.exitCode = 1;
});
