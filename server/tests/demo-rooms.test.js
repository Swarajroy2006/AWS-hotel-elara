import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEMO_ROOMS } from '../src/data/demo-rooms.js';
import { buildDemoRoom, seedDemoRooms } from '../scripts/seed-demo-rooms.js';
import { MemoryRepository } from '../src/repositories/memory-repository.js';
import { DynamoRepository } from '../src/repositories/dynamodb-repository.js';
import { dynamoDocumentClient } from '../src/config/aws.config.js';
import { roomSchema } from '../src/validators/schemas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientImagesDir = path.resolve(__dirname, '../../client/src/assets/images');

const REQUIRED_CATEGORIES = [
  'Regular',
  'Accessible',
  'Deluxe',
  'Deluxe Family',
  'Suite',
  'Penthouse',
  'Villa',
  'Long Stay',
];

const silentLogger = { info() {} };

test('DEMO_ROOMS has unique stable IDs, covers all required categories, and passes roomSchema', () => {
  const ids = DEMO_ROOMS.map((room) => room.roomId);
  assert.equal(new Set(ids).size, DEMO_ROOMS.length, 'Expected unique roomId for every demo room');

  const categories = new Set(DEMO_ROOMS.map((room) => room.category));
  for (const required of REQUIRED_CATEGORIES) {
    assert.ok(categories.has(required), `Missing required category: ${required}`);
  }

  for (const input of DEMO_ROOMS) {
    const parsed = roomSchema.parse(input);
    assert.ok(parsed.roomId, `Expected roomId on ${input.name}`);
    assert.ok(parsed.pricePerNight > 0 && parsed.pricePerNight <= 200000);

    const built = buildDemoRoom(input);
    assert.equal(built.currency, 'INR');
    assert.equal(built.status, 'ACTIVE');
    assert.deepEqual(built.images, []);
    assert.ok(built.createdAt);
    assert.ok(built.updatedAt);

    const imagePaths = [built.mainImage, ...built.gallery].filter(Boolean);
    assert.ok(imagePaths.length > 0, `Expected at least one image for ${built.roomId}`);
    for (const imagePath of imagePaths) {
      assert.match(imagePath, /^\/images\/[^/]+$/);
      const filename = imagePath.replace('/images/', '');
      assert.ok(
        fs.existsSync(path.join(clientImagesDir, filename)),
        `Missing local image asset: ${filename}`
      );
    }
  }
});

test('seedDemoRooms supports --dry-run without writing to the repository', async () => {
  const repository = new MemoryRepository({ seedRooms: false });

  const result = await seedDemoRooms({
    repository,
    dryRun: true,
    logger: silentLogger,
  });

  assert.equal(result.checked, DEMO_ROOMS.length);
  assert.equal(result.created, 0);
  assert.equal(result.updated, 0);
  assert.equal((await repository.listRooms()).length, 0);
});

test('seedDemoRooms is idempotent, skips by default, preserves images on --replace, and keeps other records intact', async () => {
  const repository = new MemoryRepository({ seedRooms: true, seedContent: true });
  const initialDevRoomCount = (await repository.listRooms()).length;

  const firstRun = await seedDemoRooms({
    repository,
    logger: silentLogger,
  });
  assert.equal(firstRun.created, DEMO_ROOMS.length);
  assert.equal(firstRun.updated, 0);
  assert.equal(firstRun.skipped, 0);
  assert.equal((await repository.listRooms()).length, initialDevRoomCount + DEMO_ROOMS.length);

  const secondRun = await seedDemoRooms({
    repository,
    logger: silentLogger,
  });
  assert.equal(secondRun.created, 0);
  assert.equal(secondRun.updated, 0);
  assert.equal(secondRun.skipped, DEMO_ROOMS.length);

  const uploadedImage = {
    key: 'rooms/demo-regular-courtyard-101/custom.jpg',
    mimeType: 'image/jpeg',
    size: 12345,
  };
  await repository.addRoomImage('demo-regular-courtyard-101', uploadedImage);
  const beforeReplace = await repository.getRoom('demo-regular-courtyard-101');

  const replaceRun = await seedDemoRooms({
    repository,
    replaceExisting: true,
    logger: silentLogger,
  });
  assert.equal(replaceRun.created, 0);
  assert.equal(replaceRun.updated, DEMO_ROOMS.length);
  assert.equal(replaceRun.skipped, 0);

  const afterReplace = await repository.getRoom('demo-regular-courtyard-101');
  assert.deepEqual(afterReplace.images, [uploadedImage]);
  assert.equal(afterReplace.createdAt, beforeReplace.createdAt);
  assert.equal((await repository.listRooms()).length, initialDevRoomCount + DEMO_ROOMS.length);
});

test('seedDemoRooms writes the expected DynamoDB room key layout via DynamoRepository', async (context) => {
  const writtenItems = [];

  context.mock.method(dynamoDocumentClient, 'send', async (command) => {
    const input = command.input;
    if (input?.Key?.PK?.startsWith('ROOM#') && input?.Key?.SK === 'META') {
      return { Item: null };
    }
    if (input?.Item) {
      writtenItems.push(input.Item);
      return {};
    }
    return {};
  });

  const repository = new DynamoRepository();
  const result = await seedDemoRooms({
    repository,
    logger: silentLogger,
  });

  assert.equal(result.created, DEMO_ROOMS.length);
  assert.equal(writtenItems.length, DEMO_ROOMS.length);

  for (const item of writtenItems) {
    assert.equal(item.PK, `ROOM#${item.roomId}`);
    assert.equal(item.SK, 'META');
    assert.equal(item.GSI1PK, 'ROOMS');
    assert.equal(item.GSI1SK, `ACTIVE#${item.roomId}`);
    assert.equal(item.currency, 'INR');
    assert.equal(item.status, 'ACTIVE');
    assert.deepEqual(item.images, []);
  }
});
