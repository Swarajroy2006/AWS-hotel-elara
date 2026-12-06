import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { MemoryRepository } from '../src/repositories/memory-repository.js';
import { DynamoRepository } from '../src/repositories/dynamodb-repository.js';
import { dynamoDocumentClient, s3Client } from '../src/config/aws.config.js';
import { environment } from '../src/config/environment.js';
import { hashPassword } from '../src/services/password-service.js';
import { publicContentCache } from '../src/services/content-cache.js';
import { migrateEditorialContent } from '../scripts/migrate-editorial-content.js';
import { startTestServer } from './server-harness.js';

async function createSessionCookie(repository, { userId, email, role, firstName = 'Test', lastName = 'User' }) {
  const now = new Date().toISOString();
  await repository.createUser({
    userId,
    firstName,
    lastName,
    email,
    normalizedEmail: email.toLowerCase(),
    phoneNumber: '',
    normalizedPhoneNumber: '',
    primaryChannel: 'email',
    passwordHash: await hashPassword('StrongPass#2027'),
    role,
    emailVerified: true,
    phoneVerified: false,
    accountStatus: 'ACTIVE',
    authVersion: 0,
    createdAt: now,
    updatedAt: now,
  });
  const sessionToken = randomBytes(32).toString('base64url');
  const csrfToken = randomBytes(32).toString('base64url');
  const nowEpoch = Math.floor(Date.now() / 1000);
  await repository.createSession({
    sessionId: randomUUID(),
    userId,
    tokenHash: createHash('sha256').update(sessionToken).digest('hex'),
    csrfHash: createHash('sha256').update(csrfToken).digest('hex'),
    createdAt: now,
    expiresAt: new Date((nowEpoch + 3600) * 1000).toISOString(),
    expiresAtEpoch: nowEpoch + 3600,
    lastActivityAt: now,
    userAgent: 'test',
    authVersion: 0,
  });
  return {
    cookie: `elara_session=${sessionToken}; elara_csrf=${csrfToken}`,
    csrf: csrfToken,
  };
}

function pngBuffer() {
  return Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
}

test('public content endpoints return only PUBLISHED items, hide drafts/archived, and support ETag/304', async (t) => {
  publicContentCache.invalidateAll();
  const repository = new MemoryRepository({ seedContent: true });
  // Add a DRAFT and an ARCHIVED facility
  await repository.createContent({
    contentType: 'FACILITY',
    contentId: 'draft-lounge',
    slug: 'draft-lounge',
    name: 'Draft Sky Lounge',
    category: 'Leisure',
    summary: 'A draft lounge that must stay hidden from public endpoints.',
    hours: '8 AM - 10 PM',
    highlights: [],
    iconKey: 'Sparkles',
    sortOrder: 5,
    status: 'DRAFT',
    version: 1,
    createdAt: '2026-02-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    createdBy: 'admin-1',
    updatedBy: 'admin-1',
  });
  await repository.createContent({
    contentType: 'FACILITY',
    contentId: 'archived-pool',
    slug: 'archived-pool',
    name: 'Archived Old Pool',
    category: 'Leisure',
    summary: 'An archived pool that must stay hidden from public endpoints.',
    hours: '8 AM - 10 PM',
    highlights: [],
    iconKey: 'Waves',
    sortOrder: 6,
    status: 'ARCHIVED',
    version: 1,
    createdAt: '2026-02-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    createdBy: 'admin-1',
    updatedBy: 'admin-1',
  });

  const { baseUrl } = await startTestServer(t, createApp({ repository }));

  const facRes = await fetch(`${baseUrl}/api/content/facilities`);
  assert.equal(facRes.status, 200);
  const etag = facRes.headers.get('etag');
  assert.ok(etag);
  assert.match(facRes.headers.get('cache-control') || '', /public/);

  const facData = await facRes.json();
  assert.equal(facData.success, true);
  assert.ok(facData.facilities.length >= 8);
  assert.equal(facData.facilities.some((f) => f.id === 'draft-lounge'), false);
  assert.equal(facData.facilities.some((f) => f.id === 'archived-pool'), false);
  // Admin metadata must not leak
  assert.equal(facData.facilities[0].createdBy, undefined);
  assert.equal(facData.facilities[0].updatedBy, undefined);

  // Conditional request with ETag -> 304
  const notModified = await fetch(`${baseUrl}/api/content/facilities`, {
    headers: { 'If-None-Match': etag },
  });
  assert.equal(notModified.status, 304);

  // Draft slug lookup -> 404
  const draftSlugRes = await fetch(`${baseUrl}/api/content/facilities/draft-lounge`);
  assert.equal(draftSlugRes.status, 404);

  // Dining, Gallery, Testimonials, Public Settings
  const [diningRes, galleryRes, testRes, settingsRes] = await Promise.all([
    fetch(`${baseUrl}/api/content/dining`),
    fetch(`${baseUrl}/api/content/gallery`),
    fetch(`${baseUrl}/api/content/testimonials`),
    fetch(`${baseUrl}/api/content/settings/public`),
  ]);
  assert.equal(diningRes.status, 200);
  assert.equal(galleryRes.status, 200);
  assert.equal(testRes.status, 200);
  assert.equal(settingsRes.status, 200);
  const diningJson = await diningRes.json();
  assert.ok(diningJson.dining.menuItems.length >= 7);
  const settingsJson = await settingsRes.json();
  assert.equal(settingsJson.settings.hotelName, 'Hotel Elara');
});

test('admin content lifecycle, optimistic concurrency, slug uniqueness, cache invalidation, and audit logs', async (t) => {
  publicContentCache.invalidateAll();
  const repository = new MemoryRepository({ seedContent: false });
  const admin = await createSessionCookie(repository, {
    userId: 'admin-cms-1',
    email: 'admin-cms@example.com',
    role: 'ADMIN',
  });
  const guest = await createSessionCookie(repository, {
    userId: 'guest-cms-1',
    email: 'guest-cms@example.com',
    role: 'GUEST',
  });

  const { baseUrl } = await startTestServer(t, createApp({ repository }));

  // Authz & CSRF checks
  const unauthRes = await fetch(`${baseUrl}/api/admin/content`);
  assert.equal(unauthRes.status, 401);

  const guestRes = await fetch(`${baseUrl}/api/admin/content`, {
    headers: { Cookie: guest.cookie },
  });
  assert.equal(guestRes.status, 403);

  const missingCsrf = await fetch(`${baseUrl}/api/admin/content/testimonials`, {
    method: 'POST',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      quote: 'Wonderful quiet stay in the cypress courtyard.',
      guestName: 'Aarav Sen',
      origin: 'Kolkata',
      stayNote: 'Canopy Suite',
    }),
  });
  assert.equal(missingCsrf.status, 403);

  // Create draft testimonial
  const createRes = await fetch(`${baseUrl}/api/admin/content/testimonials`, {
    method: 'POST',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      quote: 'Wonderful quiet stay in the cypress courtyard.',
      guestName: 'Aarav Sen',
      origin: 'Kolkata',
      stayNote: 'Canopy Suite',
      sortOrder: 10,
    }),
  });
  assert.equal(createRes.status, 201);
  assert.match(createRes.headers.get('cache-control') || '', /no-store/);
  const { item: created } = await createRes.json();
  assert.equal(created.status, 'DRAFT');
  assert.equal(created.version, 1);

  // Duplicate slug rejected
  const dupSlugRes = await fetch(`${baseUrl}/api/admin/content/testimonials`, {
    method: 'POST',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      slug: created.slug,
      quote: 'Another guest quote with duplicate slug.',
      guestName: 'Riya Das',
      origin: 'Delhi',
      stayNote: 'Forest King',
    }),
  });
  assert.equal(dupSlugRes.status, 409);

  // Public list is empty before publish (populates cache with [])
  const pubBefore = await fetch(`${baseUrl}/api/content/testimonials`);
  const pubBeforeJson = await pubBefore.json();
  assert.equal(pubBeforeJson.testimonials.length, 0);

  // Update testimonial
  const updateRes = await fetch(`${baseUrl}/api/admin/content/TESTIMONIAL/${created.id}`, {
    method: 'PUT',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expectedVersion: 1,
      origin: 'Kolkata, India',
    }),
  });
  assert.equal(updateRes.status, 200);
  const { item: updated } = await updateRes.json();
  assert.equal(updated.version, 2);
  assert.equal(updated.origin, 'Kolkata, India');

  // Stale version update -> 409
  const staleRes = await fetch(`${baseUrl}/api/admin/content/TESTIMONIAL/${created.id}`, {
    method: 'PUT',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expectedVersion: 1,
      origin: 'Stale Origin',
    }),
  });
  assert.equal(staleRes.status, 409);

  // Publish testimonial -> invalidates cache
  const pubRes = await fetch(`${baseUrl}/api/admin/content/TESTIMONIAL/${created.id}/publish`, {
    method: 'PATCH',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expectedVersion: 2 }),
  });
  assert.equal(pubRes.status, 200);
  const { item: published } = await pubRes.json();
  assert.equal(published.status, 'PUBLISHED');
  assert.ok(published.publishedAt);

  // Public endpoint now returns the newly published testimonial immediately
  const pubAfter = await fetch(`${baseUrl}/api/content/testimonials`);
  const pubAfterJson = await pubAfter.json();
  assert.equal(pubAfterJson.testimonials.length, 1);
  assert.equal(pubAfterJson.testimonials[0].guestName, 'Aarav Sen');

  // Unpublish -> returns to DRAFT, hidden publicly
  const unpubRes = await fetch(`${baseUrl}/api/admin/content/TESTIMONIAL/${created.id}/unpublish`, {
    method: 'PATCH',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expectedVersion: 3 }),
  });
  assert.equal(unpubRes.status, 200);
  const pubAfterUnpub = await (await fetch(`${baseUrl}/api/content/testimonials`)).json();
  assert.equal(pubAfterUnpub.testimonials.length, 0);

  // Archive via DELETE -> ARCHIVED, then restore -> DRAFT
  const delRes = await fetch(`${baseUrl}/api/admin/content/TESTIMONIAL/${created.id}`, {
    method: 'DELETE',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
    },
  });
  assert.equal(delRes.status, 200);
  const delJson = await delRes.json();
  assert.equal(delJson.item.status, 'ARCHIVED');

  const restoreRes = await fetch(`${baseUrl}/api/admin/content/TESTIMONIAL/${created.id}/restore`, {
    method: 'PATCH',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expectedVersion: 5 }),
  });
  assert.equal(restoreRes.status, 200);
  const restoreJson = await restoreRes.json();
  assert.equal(restoreJson.item.status, 'DRAFT');

  // Verify audit logs recorded
  const auditRes = await repository.listAuditLogs({ entityType: 'TESTIMONIAL', entityId: created.id });
  assert.ok(auditRes.logs.length >= 5);
});

test('publish rejects incomplete content, and pagination + reorder work', async (t) => {
  publicContentCache.invalidateAll();
  const repository = new MemoryRepository({ seedContent: false });
  const admin = await createSessionCookie(repository, {
    userId: 'admin-cms-2',
    email: 'admin-cms2@example.com',
    role: 'ADMIN',
  });
  const { baseUrl } = await startTestServer(t, createApp({ repository }));

  // Create facility without image
  const facRes = await fetch(`${baseUrl}/api/admin/content/facilities`, {
    method: 'POST',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Cedar Sauna',
      category: 'Wellness',
      summary: 'A quiet cedarwood sauna overlooking the garden.',
      hours: '7 AM - 9 PM',
      sortOrder: 10,
    }),
  });
  assert.equal(facRes.status, 201);
  const { item: fac } = await facRes.json();

  // Publishing without image -> 422
  const pubFail = await fetch(`${baseUrl}/api/admin/content/FACILITY/${fac.id}/publish`, {
    method: 'PATCH',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expectedVersion: fac.version }),
  });
  assert.equal(pubFail.status, 422);

  // Create second facility for pagination & reorder
  const fac2Res = await fetch(`${baseUrl}/api/admin/content/facilities`, {
    method: 'POST',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Tea Pavilion',
      category: 'Grounds',
      summary: 'Outdoor pavilion for morning herbal tea.',
      hours: '6 AM - 6 PM',
      sortOrder: 20,
    }),
  });
  const { item: fac2 } = await fac2Res.json();

  // Pagination limit=1
  const page1 = await (
    await fetch(`${baseUrl}/api/admin/content?type=FACILITY&limit=1`, {
      headers: { Cookie: admin.cookie },
    })
  ).json();
  assert.equal(page1.items.length, 1);
  assert.equal(page1.page.hasNextPage, true);
  assert.ok(page1.page.nextCursor);

  const page2 = await (
    await fetch(`${baseUrl}/api/admin/content?type=FACILITY&limit=1&cursor=${encodeURIComponent(page1.page.nextCursor)}`, {
      headers: { Cookie: admin.cookie },
    })
  ).json();
  assert.equal(page2.items.length, 1);
  assert.notEqual(page2.items[0].id, page1.items[0].id);

  // Reorder
  const reorderRes = await fetch(`${baseUrl}/api/admin/content/FACILITY/reorder`, {
    method: 'PATCH',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      items: [
        { id: fac2.id, sortOrder: 5, expectedVersion: fac2.version },
        { id: fac.id, sortOrder: 15, expectedVersion: fac.version },
      ],
    }),
  });
  assert.equal(reorderRes.status, 200);
});

test('editorial image upload validates type/size and blocks deleting assets referenced by published content', async (t) => {
  publicContentCache.invalidateAll();
  const repository = new MemoryRepository({ seedContent: false });
  const admin = await createSessionCookie(repository, {
    userId: 'admin-cms-3',
    email: 'admin-cms3@example.com',
    role: 'ADMIN',
  });

  const origSend = s3Client.send;
  const origRegion = environment.aws.region;
  const origBucket = environment.s3.bucketName;
  s3Client.send = async () => ({ ETag: '"mock-etag"' });
  Object.defineProperty(environment.aws, 'region', { value: 'ap-south-1', configurable: true });
  Object.defineProperty(environment.s3, 'bucketName', { value: 'test-bucket', configurable: true });
  t.after(() => {
    s3Client.send = origSend;
    Object.defineProperty(environment.aws, 'region', { value: origRegion, configurable: true });
    Object.defineProperty(environment.s3, 'bucketName', { value: origBucket, configurable: true });
  });

  const { baseUrl } = await startTestServer(t, createApp({ repository }));

  const createRes = await fetch(`${baseUrl}/api/admin/content/gallery`, {
    method: 'POST',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Courtyard Dawn',
      category: 'Architecture',
      altText: 'Limestone courtyard at dawn',
    }),
  });
  const { item: gal } = await createRes.json();

  // Reject invalid MIME type
  const badForm = new FormData();
  badForm.append('image', new Blob(['not an image'], { type: 'text/plain' }), 'notes.txt');
  const badRes = await fetch(`${baseUrl}/api/admin/content/GALLERY/${gal.id}/assets`, {
    method: 'POST',
    headers: { Origin: 'http://localhost:5173', Cookie: admin.cookie, 'x-csrf-token': admin.csrf },
    body: badForm,
  });
  assert.equal(badRes.status, 400);

  // Upload valid PNG
  const goodForm = new FormData();
  goodForm.append('image', new Blob([pngBuffer()], { type: 'image/png' }), 'dawn.png');
  goodForm.append('altText', 'Limestone courtyard at dawn');
  const uploadRes = await fetch(`${baseUrl}/api/admin/content/GALLERY/${gal.id}/assets`, {
    method: 'POST',
    headers: { Origin: 'http://localhost:5173', Cookie: admin.cookie, 'x-csrf-token': admin.csrf },
    body: goodForm,
  });
  assert.equal(uploadRes.status, 201);
  const { asset, item: withAsset } = await uploadRes.json();
  assert.ok(asset.key.startsWith('public/content/gallery/'));

  // Publish gallery item
  const pubRes = await fetch(`${baseUrl}/api/admin/content/GALLERY/${gal.id}/publish`, {
    method: 'PATCH',
    headers: {
      Origin: 'http://localhost:5173',
      Cookie: admin.cookie,
      'x-csrf-token': admin.csrf,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expectedVersion: withAsset.version }),
  });
  assert.equal(pubRes.status, 200);

  // Deleting asset while referenced by published content -> 409 ASSET_IN_USE
  const deleteBlocked = await fetch(
    `${baseUrl}/api/admin/content/GALLERY/${gal.id}/assets/${asset.assetId}`,
    {
      method: 'DELETE',
      headers: { Origin: 'http://localhost:5173', Cookie: admin.cookie, 'x-csrf-token': admin.csrf },
    }
  );
  assert.equal(deleteBlocked.status, 409);
});

test('DynamoRepository uses QueryCommand on GSI1, TransactWriteCommand for slug uniqueness, and strips undefined', async (t) => {
  const calls = [];
  const origSend = dynamoDocumentClient.send;
  dynamoDocumentClient.send = async (cmd) => {
    calls.push(cmd);
    if (cmd.constructor.name === 'QueryCommand') {
      return { Items: [], LastEvaluatedKey: undefined };
    }
    if (cmd.constructor.name === 'GetCommand') {
      return { Item: undefined };
    }
    return {};
  };
  t.after(() => {
    dynamoDocumentClient.send = origSend;
  });

  const repo = new DynamoRepository();
  await repo.listContent({ contentType: 'FACILITY', status: 'PUBLISHED', limit: 20 });
  const queryCmd = calls.find((c) => c.constructor.name === 'QueryCommand');
  assert.ok(queryCmd);
  assert.equal(queryCmd.input.IndexName, 'GSI1');
  assert.equal(queryCmd.input.ExpressionAttributeValues[':pk'], 'CONTENT#FACILITY');
  assert.equal(queryCmd.input.ExpressionAttributeValues[':statusPrefix'], 'PUBLISHED#');

  await repo.createContent({
    contentType: 'FACILITY',
    contentId: 'dyn-fac',
    slug: 'dyn-fac',
    name: 'Dynamo Facility',
    category: 'Wellness',
    summary: 'Stored in DynamoDB.',
    hours: '9 AM - 5 PM',
    description: undefined,
    sortOrder: 10,
    status: 'DRAFT',
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  const txCmd = calls.find((c) => c.constructor.name === 'TransactWriteCommand');
  assert.ok(txCmd);
  assert.equal(txCmd.input.TransactItems.length, 2);
  const putItem = txCmd.input.TransactItems[0].Put.Item;
  assert.equal('description' in putItem, false);
  assert.equal(putItem.PK, 'CONTENT#FACILITY#dyn-fac');
  assert.equal(txCmd.input.TransactItems[1].Put.Item.PK, 'UNIQUE#CONTENT_SLUG#FACILITY#dyn-fac');
});

test('migration script is idempotent, defaults to DRAFT, and supports --publish and --dry-run', async () => {
  const repository = new MemoryRepository({ seedContent: false });

  const dryReport = await migrateEditorialContent({ repository, dryRun: true, publish: false });
  assert.equal(dryReport.created, 26);
  assert.equal(dryReport.failed, 0);
  const afterDry = await repository.listContent({ limit: 100 });
  assert.equal(afterDry.items.length, 0);

  const firstRun = await migrateEditorialContent({ repository, dryRun: false, publish: false });
  assert.equal(firstRun.created, 26);
  assert.equal(firstRun.failed, 0);
  const drafts = await repository.listContent({ status: 'DRAFT', limit: 100 });
  assert.equal(drafts.items.length, 26);

  // Second run skips existing records without overwriting
  const secondRun = await migrateEditorialContent({ repository, dryRun: false, publish: true });
  assert.equal(secondRun.created, 0);
  assert.equal(secondRun.skipped, 26);
});
