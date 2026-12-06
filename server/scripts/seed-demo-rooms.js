import { DEMO_ROOMS } from '../src/data/demo-rooms.js';
import { createRepository } from '../src/repositories/index.js';
import { roomSchema } from '../src/validators/schemas.js';

const replaceExisting = process.argv.includes('--replace');
const dryRun = process.argv.includes('--dry-run');
const repository = dryRun ? null : createRepository({ seedRooms: false });

function buildRoom(input, current = null) {
  const now = new Date().toISOString();
  const validated = roomSchema.parse(input);
  return {
    ...validated,
    currency: 'INR',
    status: 'ACTIVE',
    mainImage: input.mainImage || null,
    gallery: input.gallery || [],
    images: current?.images || [],
    createdAt: current?.createdAt || now,
    updatedAt: now,
  };
}

let created = 0;
let updated = 0;
let skipped = 0;

for (const input of DEMO_ROOMS) {
  const current = dryRun ? null : await repository.getRoom(input.roomId);

  if (current && !replaceExisting) {
    skipped += 1;
    console.info(`Skipped existing room: ${input.roomId}`);
    continue;
  }

  const room = buildRoom(input, current);
  if (dryRun) {
    console.info(`[dry-run] ${current ? 'Would update' : 'Would create'}: ${room.roomId} (${room.category})`);
    continue;
  }

  await repository.saveRoom(room, current
    ? { expectedUpdatedAt: current.updatedAt }
    : { create: true });

  if (current) {
    updated += 1;
    console.info(`Updated demo room: ${room.roomId}`);
  } else {
    created += 1;
    console.info(`Created demo room: ${room.roomId}`);
  }
}

console.info(
  dryRun
    ? `Demo room dry run complete: ${DEMO_ROOMS.length} rooms checked.`
    : `Demo room seed complete: ${created} created, ${updated} updated, ${skipped} skipped.`,
);
