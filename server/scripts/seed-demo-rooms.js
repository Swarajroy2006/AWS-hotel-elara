import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEMO_ROOMS } from '../src/data/demo-rooms.js';
import { createRepository } from '../src/repositories/index.js';
import { roomSchema } from '../src/validators/schemas.js';

export function buildDemoRoom(input, current = null, now = new Date().toISOString()) {
  const validated = roomSchema.parse(input);
  if (!validated.roomId) {
    throw new Error(`Demo room "${validated.name}" is missing a stable roomId.`);
  }
  return {
    ...validated,
    currency: 'INR',
    status: 'ACTIVE',
    mainImage: input.mainImage || null,
    gallery: Array.isArray(input.gallery) ? [...input.gallery] : [],
    images: Array.isArray(current?.images) ? [...current.images] : [],
    createdAt: current?.createdAt || now,
    updatedAt: now,
  };
}

function assertUniqueRoomIds(rooms) {
  const seen = new Set();
  for (const room of rooms) {
    if (!room.roomId) {
      throw new Error(`Demo room "${room.name}" is missing a stable roomId.`);
    }
    if (seen.has(room.roomId)) {
      throw new Error(`Duplicate demo roomId detected: ${room.roomId}`);
    }
    seen.add(room.roomId);
  }
}

export async function seedDemoRooms({
  rooms = DEMO_ROOMS,
  repository = null,
  replaceExisting = false,
  dryRun = false,
  logger = console,
} = {}) {
  assertUniqueRoomIds(rooms);

  const targetRepository = dryRun
    ? repository
    : (repository ?? createRepository({ seedRooms: false }));

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const input of rooms) {
    const current = targetRepository ? await targetRepository.getRoom(input.roomId) : null;

    if (current && !replaceExisting) {
      skipped += 1;
      logger.info(`Skipped existing room: ${input.roomId}`);
      continue;
    }

    const room = buildDemoRoom(input, current);
    if (dryRun) {
      logger.info(
        `[dry-run] ${current ? 'Would update' : 'Would create'}: ${room.roomId} (${room.category})`
      );
      continue;
    }

    await targetRepository.saveRoom(
      room,
      current ? { expectedUpdatedAt: current.updatedAt } : { create: true }
    );

    if (current) {
      updated += 1;
      logger.info(`Updated demo room: ${room.roomId}`);
    } else {
      created += 1;
      logger.info(`Created demo room: ${room.roomId}`);
    }
  }

  logger.info(
    dryRun
      ? `Demo room dry run complete: ${rooms.length} rooms checked.`
      : `Demo room seed complete: ${created} created, ${updated} updated, ${skipped} skipped.`
  );

  return { checked: rooms.length, created, updated, skipped };
}

const isMainModule =
  Boolean(process.argv[1]) &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMainModule) {
  const replaceExisting = process.argv.includes('--replace');
  const dryRun = process.argv.includes('--dry-run');
  await seedDemoRooms({ replaceExisting, dryRun });
}
