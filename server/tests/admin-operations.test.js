import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { MemoryRepository } from '../src/repositories/memory-repository.js';
import { DynamoRepository } from '../src/repositories/dynamodb-repository.js';
import { dynamoDocumentClient } from '../src/config/aws.config.js';
import { hashPassword } from '../src/services/password-service.js';

async function startServer(repository) {
  const app = createApp({ repository });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}/api`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function createSessionCookie(repository, { userId, email, role, firstName, lastName, phoneNumber }) {
  const now = new Date().toISOString();
  await repository.createUser({
    userId,
    firstName,
    lastName,
    email,
    normalizedEmail: email.toLowerCase(),
    phoneNumber: phoneNumber || '',
    normalizedPhoneNumber: phoneNumber || '',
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

function seedBooking(repository, overrides = {}) {
  const bookingId = overrides.bookingId || `bk-${Math.random().toString(36).slice(2, 10)}`;
  const createdAt = overrides.createdAt || '2026-12-01T10:00:00.000Z';
  const booking = {
    bookingId,
    paymentAttemptId: overrides.paymentAttemptId || `att-${bookingId}`,
    userId: overrides.userId || 'guest-1',
    guest: {
      email: 'guest@example.com',
      firstName: 'Asha',
      lastName: 'Rao',
      phoneNumber: '+919876543210',
      ...(overrides.guest || {}),
    },
    roomId: overrides.roomId || 'elara-suite',
    roomName: overrides.roomName || 'The Elara Suite',
    roomCategory: 'Suites',
    checkIn: overrides.checkIn || '2027-06-10',
    checkOut: overrides.checkOut || '2027-06-12',
    nights: overrides.nights || ['2027-06-10', '2027-06-11'],
    guestCount: 2,
    pricePerNight: overrides.pricePerNight ?? 24000,
    totalPrice: overrides.totalPrice ?? 48000,
    currency: 'INR',
    paymentAmount: (overrides.totalPrice ?? 48000) * 100,
    paymentStatus: overrides.paymentStatus || 'SIMULATED',
    status: overrides.status || 'CONFIRMED',
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  };
  repository.bookings.set(bookingId, booking);
  return booking;
}

test('admin booking endpoints enforce admin authorization', async () => {
  const repository = new MemoryRepository();
  const { baseUrl, close } = await startServer(repository);
  try {
    const guestAuth = await createSessionCookie(repository, {
      userId: 'guest-user-1',
      email: 'guest@example.com',
      role: 'GUEST',
      firstName: 'Guest',
      lastName: 'One',
    });

    const unauth = await fetch(`${baseUrl}/admin/bookings`);
    assert.equal(unauth.status, 401);

    const forbidden = await fetch(`${baseUrl}/admin/bookings`, {
      headers: { cookie: guestAuth.cookie },
    });
    assert.equal(forbidden.status, 403);
    assert.equal((await forbidden.json()).error.code, 'ADMIN_REQUIRED');

    const forbiddenDetail = await fetch(`${baseUrl}/admin/bookings/bk-1`, {
      headers: { cookie: guestAuth.cookie },
    });
    assert.equal(forbiddenDetail.status, 403);
  } finally {
    await close();
  }
});

test('admin booking list supports filtering, sorting, and cursor pagination', async () => {
  const repository = new MemoryRepository();
  const { baseUrl, close } = await startServer(repository);
  try {
    const adminAuth = await createSessionCookie(repository, {
      userId: 'admin-1',
      email: 'admin@elara.test',
      role: 'ADMIN',
      firstName: 'Admin',
      lastName: 'User',
    });

    seedBooking(repository, {
      bookingId: 'bk-a',
      userId: 'u-1',
      guest: { firstName: 'Zara', lastName: 'Sen', email: 'zara@example.com', phoneNumber: '+919811111111' },
      roomId: 'elara-suite',
      roomName: 'The Elara Suite',
      checkIn: '2027-07-10',
      checkOut: '2027-07-12',
      totalPrice: 48000,
      status: 'CONFIRMED',
      paymentStatus: 'SIMULATED',
      createdAt: '2026-12-01T10:00:00.000Z',
    });
    seedBooking(repository, {
      bookingId: 'bk-b',
      userId: 'u-2',
      guest: { firstName: 'Aarav', lastName: 'Mehta', email: 'aarav@example.com', phoneNumber: '+919822222222' },
      roomId: 'botanical-king',
      roomName: 'Botanical King Room',
      checkIn: '2027-07-05',
      checkOut: '2027-07-08',
      totalPrice: 36000,
      status: 'CONFIRMED',
      paymentStatus: 'CAPTURED',
      createdAt: '2026-12-02T10:00:00.000Z',
    });
    seedBooking(repository, {
      bookingId: 'bk-c',
      userId: 'u-1',
      guest: { firstName: 'Maya', lastName: 'Das', email: 'maya@example.com', phoneNumber: '+919833333333' },
      roomId: 'elara-suite',
      roomName: 'The Elara Suite',
      checkIn: '2027-07-01',
      checkOut: '2027-07-03',
      totalPrice: 48000,
      status: 'CANCELLED',
      paymentStatus: 'SIMULATED',
      createdAt: '2026-12-03T10:00:00.000Z',
    });

    // Page 1 of 2 sorted by createdAt desc
    const page1Res = await fetch(`${baseUrl}/admin/bookings?limit=2&sortBy=createdAt&sortDirection=desc`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.equal(page1Res.status, 200);
    const page1 = await page1Res.json();
    assert.equal(page1.bookings.length, 2);
    assert.deepEqual(
      page1.bookings.map((b) => b.bookingId),
      ['bk-c', 'bk-b']
    );
    assert.equal(page1.page.hasNextPage, true);
    assert.ok(page1.page.nextCursor);

    // Page 2
    const page2Res = await fetch(
      `${baseUrl}/admin/bookings?limit=2&sortBy=createdAt&sortDirection=desc&cursor=${encodeURIComponent(page1.page.nextCursor)}`,
      { headers: { cookie: adminAuth.cookie } }
    );
    assert.equal(page2Res.status, 200);
    const page2 = await page2Res.json();
    assert.deepEqual(
      page2.bookings.map((b) => b.bookingId),
      ['bk-a']
    );
    assert.equal(page2.page.hasNextPage, false);
    assert.equal(page2.page.nextCursor, null);

    // Tampered / mismatched sort cursor returns 400 PAGINATION_CURSOR_INVALID
    const badCursorRes = await fetch(
      `${baseUrl}/admin/bookings?limit=2&sortBy=checkIn&sortDirection=asc&cursor=${encodeURIComponent(page1.page.nextCursor)}`,
      { headers: { cookie: adminAuth.cookie } }
    );
    assert.equal(badCursorRes.status, 400);
    assert.equal((await badCursorRes.json()).error.code, 'PAGINATION_CURSOR_INVALID');

    const garbageCursorRes = await fetch(`${baseUrl}/admin/bookings?cursor=not-a-valid-cursor`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.equal(garbageCursorRes.status, 400);
    assert.equal((await garbageCursorRes.json()).error.code, 'PAGINATION_CURSOR_INVALID');

    // Search by phone, roomId, paymentStatus, and sort by totalPrice asc with deterministic tie-breaker
    const phoneRes = await fetch(`${baseUrl}/admin/bookings?search=${encodeURIComponent('9822222222')}`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.deepEqual(
      (await phoneRes.json()).bookings.map((b) => b.bookingId),
      ['bk-b']
    );

    const sortRes = await fetch(`${baseUrl}/admin/bookings?sortBy=totalPrice&sortDirection=asc`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.deepEqual(
      (await sortRes.json()).bookings.map((b) => b.bookingId),
      ['bk-b', 'bk-a', 'bk-c']
    );

    const statusRes = await fetch(`${baseUrl}/admin/bookings?status=CONFIRMED&roomId=elara-suite`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.deepEqual(
      (await statusRes.json()).bookings.map((b) => b.bookingId),
      ['bk-a']
    );
  } finally {
    await close();
  }
});

test('admin booking detail returns complete safe representation and redacts secrets', async () => {
  const repository = new MemoryRepository();
  const { baseUrl, close } = await startServer(repository);
  try {
    const adminAuth = await createSessionCookie(repository, {
      userId: 'admin-1',
      email: 'admin@elara.test',
      role: 'ADMIN',
      firstName: 'Admin',
      lastName: 'User',
    });
    await createSessionCookie(repository, {
      userId: 'guest-detail-1',
      email: 'priya@example.com',
      role: 'GUEST',
      firstName: 'Priya',
      lastName: 'Nair',
      phoneNumber: '+919844444444',
    });
    seedBooking(repository, {
      bookingId: 'bk-detail-1',
      userId: 'guest-detail-1',
      guest: { firstName: 'Priya', lastName: 'Nair', email: 'priya@example.com', phoneNumber: '+919844444444' },
    });

    const res = await fetch(`${baseUrl}/admin/bookings/bk-detail-1`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.equal(res.status, 200);
    const { booking } = await res.json();
    assert.equal(booking.bookingId, 'bk-detail-1');
    assert.equal(booking.guestProfile.email, 'priya@example.com');
    assert.equal(booking.guestProfile.passwordHash, undefined);
    assert.equal(booking.pricing.totalAmountPaise, 4800000);
    assert.equal(booking.payment.status, 'SIMULATED');
    assert.ok(Array.isArray(booking.auditTimeline));

    const missing = await fetch(`${baseUrl}/admin/bookings/nonexistent`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).error.code, 'BOOKING_NOT_FOUND');
  } finally {
    await close();
  }
});

test('DynamoRepository listAdminBookings uses GSI2/GSI1 with opaque LastEvaluatedKey cursor', async (context) => {
  const queries = [];
  context.mock.method(dynamoDocumentClient, 'send', async (command) => {
    queries.push(command.input);
    if (queries.length === 1) {
      return {
        Items: [{ bookingId: 'bk-1', status: 'CONFIRMED', createdAt: '2026-12-02T00:00:00.000Z' }],
        LastEvaluatedKey: { PK: 'BOOKING#bk-1', SK: 'META', GSI2PK: 'BOOKINGS', GSI2SK: '2026-12-02T00:00:00.000Z#bk-1' },
      };
    }
    return {
      Items: [{ bookingId: 'bk-2', status: 'CONFIRMED', createdAt: '2026-12-01T00:00:00.000Z' }],
      LastEvaluatedKey: undefined,
    };
  });

  const repo = new DynamoRepository();
  const page1 = await repo.listAdminBookings({ limit: 1, sortBy: 'createdAt', sortDirection: 'desc' });
  assert.equal(page1.bookings.length, 1);
  assert.equal(page1.page.hasNextPage, true);
  assert.ok(page1.page.nextCursor);
  assert.equal(page1.page.nextCursor.includes('GSI2PK'), false);
  assert.equal(queries[0].KeyConditionExpression, 'GSI2PK = :pk');
  assert.equal(queries[0].Limit, 1);

  const page2 = await repo.listAdminBookings({
    limit: 1,
    sortBy: 'createdAt',
    sortDirection: 'desc',
    cursor: page1.page.nextCursor,
  });
  assert.equal(page2.bookings.length, 1);
  assert.equal(page2.page.hasNextPage, false);
  assert.deepEqual(queries[1].ExclusiveStartKey, {
    PK: 'BOOKING#bk-1',
    SK: 'META',
    GSI2PK: 'BOOKINGS',
    GSI2SK: '2026-12-02T00:00:00.000Z#bk-1',
  });
});

test('check-in, check-out, cancellation state machine and audit logs work end-to-end', async () => {
  const repository = new MemoryRepository();
  const { baseUrl, close } = await startServer(repository);
  try {
    const adminAuth = await createSessionCookie(repository, {
      userId: 'admin-ops-1',
      email: 'ops@elara.test',
      role: 'ADMIN',
      firstName: 'Ops',
      lastName: 'Admin',
    });

    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const dayAfter = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

    // 1. Booking starting today: check-in -> early check-out rejected -> early check-out with override -> idempotent
    seedBooking(repository, {
      bookingId: 'bk-stay-1',
      checkIn: today,
      checkOut: dayAfter,
      nights: [today, tomorrow],
      status: 'CONFIRMED',
    });
    repository.reservations.set(`elara-suite#${today}`, { bookingId: 'bk-stay-1', status: 'ACTIVE' });
    repository.reservations.set(`elara-suite#${tomorrow}`, { bookingId: 'bk-stay-1', status: 'ACTIVE' });

    const checkInRes = await fetch(`${baseUrl}/admin/bookings/bk-stay-1/check-in`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:5173',
        cookie: adminAuth.cookie,
        'x-csrf-token': adminAuth.csrf,
      },
      body: JSON.stringify({}),
    });
    assert.equal(checkInRes.status, 200);
    const checkedIn = (await checkInRes.json()).booking;
    assert.equal(checkedIn.status, 'CHECKED_IN');
    assert.ok(checkedIn.operations.checkedInAt);
    // Reservations must remain ACTIVE after check-in
    assert.equal(repository.reservations.get(`elara-suite#${today}`).status, 'ACTIVE');

    // Idempotent re-check-in
    const checkInAgain = await fetch(`${baseUrl}/admin/bookings/bk-stay-1/check-in`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:5173',
        cookie: adminAuth.cookie,
        'x-csrf-token': adminAuth.csrf,
      },
      body: JSON.stringify({}),
    });
    assert.equal(checkInAgain.status, 200);
    assert.equal((await checkInAgain.json()).booking.status, 'CHECKED_IN');

    // Early check-out without override fails 409 CHECK_OUT_NOT_ALLOWED
    const badCheckOut = await fetch(`${baseUrl}/admin/bookings/bk-stay-1/check-out`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:5173',
        cookie: adminAuth.cookie,
        'x-csrf-token': adminAuth.csrf,
      },
      body: JSON.stringify({}),
    });
    assert.equal(badCheckOut.status, 409);
    assert.equal((await badCheckOut.json()).error.code, 'CHECK_OUT_NOT_ALLOWED');

    // Early check-out with override succeeds
    const goodCheckOut = await fetch(`${baseUrl}/admin/bookings/bk-stay-1/check-out`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:5173',
        cookie: adminAuth.cookie,
        'x-csrf-token': adminAuth.csrf,
      },
      body: JSON.stringify({ earlyCheckOutOverride: true, overrideReason: 'Guest departing early' }),
    });
    assert.equal(goodCheckOut.status, 200);
    const checkedOut = (await goodCheckOut.json()).booking;
    assert.equal(checkedOut.status, 'CHECKED_OUT');
    assert.equal(checkedOut.operations.earlyCheckOutOverride.reason, 'Guest departing early');

    // Cannot cancel CHECKED_OUT booking
    const badCancel = await fetch(`${baseUrl}/admin/bookings/bk-stay-1/cancel`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:5173',
        cookie: adminAuth.cookie,
        'x-csrf-token': adminAuth.csrf,
      },
      body: JSON.stringify({ reason: 'Too late' }),
    });
    assert.equal(badCancel.status, 409);
    assert.equal((await badCancel.json()).error.code, 'INVALID_BOOKING_TRANSITION');

    // 2. Future booking: early check-in rejected without override, then cancelled releasing nights
    seedBooking(repository, {
      bookingId: 'bk-future-1',
      roomId: 'botanical-king',
      checkIn: tomorrow,
      checkOut: dayAfter,
      nights: [tomorrow],
      status: 'CONFIRMED',
    });
    repository.reservations.set(`botanical-king#${tomorrow}`, { bookingId: 'bk-future-1', status: 'ACTIVE' });

    const earlyCheckInFail = await fetch(`${baseUrl}/admin/bookings/bk-future-1/check-in`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:5173',
        cookie: adminAuth.cookie,
        'x-csrf-token': adminAuth.csrf,
      },
      body: JSON.stringify({}),
    });
    assert.equal(earlyCheckInFail.status, 409);
    assert.equal((await earlyCheckInFail.json()).error.code, 'CHECK_IN_NOT_ALLOWED');

    const cancelRes = await fetch(`${baseUrl}/admin/bookings/bk-future-1/cancel`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:5173',
        cookie: adminAuth.cookie,
        'x-csrf-token': adminAuth.csrf,
      },
      body: JSON.stringify({ reason: 'Guest requested cancellation' }),
    });
    assert.equal(cancelRes.status, 200);
    const cancelled = (await cancelRes.json()).booking;
    assert.equal(cancelled.status, 'CANCELLED');
    assert.equal(cancelled.cancellation.reason, 'Guest requested cancellation');
    assert.equal(repository.reservations.get(`botanical-king#${tomorrow}`).status, 'RELEASED');

    // Audit logs endpoint returns recorded events
    const auditRes = await fetch(`${baseUrl}/admin/audit-logs?entityType=BOOKING&limit=10`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.equal(auditRes.status, 200);
    const auditData = await auditRes.json();
    assert.ok(auditData.logs.length >= 3);
    assert.ok(auditData.logs.some((log) => log.action === 'BOOKING_CHECK_IN'));
    assert.ok(auditData.logs.some((log) => log.action === 'BOOKING_EARLY_CHECK_OUT_OVERRIDE'));
    assert.ok(auditData.logs.some((log) => log.action === 'BOOKING_CANCEL'));
  } finally {
    await close();
  }
});

test('refund workflow supports full, partial, idempotent, failure, and concurrent refunds', async () => {
  const repository = new MemoryRepository();
  let shouldFailProvider = false;
  let providerCalls = 0;
  const refundProvider = {
    async issueRefund({ amountPaise, idempotencyKey }) {
      providerCalls += 1;
      if (shouldFailProvider) {
        throw new Error('Gateway timeout');
      }
      return {
        provider: 'DEMO_SIMULATION',
        providerRefundId: `rfnd_test_${idempotencyKey}`,
        amountPaise,
        status: 'PROCESSED',
        processedAt: new Date().toISOString(),
      };
    },
  };

  const app = createApp({ repository, refundProvider });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    const adminAuth = await createSessionCookie(repository, {
      userId: 'admin-refund-1',
      email: 'refund-admin@elara.test',
      role: 'ADMIN',
      firstName: 'Refund',
      lastName: 'Admin',
    });

    const headers = {
      'content-type': 'application/json',
      origin: 'http://localhost:5173',
      cookie: adminAuth.cookie,
      'x-csrf-token': adminAuth.csrf,
    };

    // 1. Unpaid booking refund rejected
    seedBooking(repository, {
      bookingId: 'bk-unpaid',
      status: 'PENDING_PAYMENT',
      paymentStatus: 'CREATED',
      totalPrice: 10000,
    });
    const unpaidRes = await fetch(`${baseUrl}/admin/bookings/bk-unpaid/refund`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ reason: 'Test unpaid', idempotencyKey: 'idem-unpaid-1' }),
    });
    assert.equal(unpaidRes.status, 409);
    assert.equal((await unpaidRes.json()).error.code, 'REFUND_NOT_ALLOWED');

    // 2. Partial refund + duplicate idempotent request + exceeding amount + second partial completing full refund
    seedBooking(repository, {
      bookingId: 'bk-partial',
      status: 'CANCELLED',
      paymentStatus: 'SIMULATED',
      totalPrice: 10000, // 1,000,000 paise
    });

    const overRes = await fetch(`${baseUrl}/admin/bookings/bk-partial/refund`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 1000001, reason: 'Too much', idempotencyKey: 'idem-over-1' }),
    });
    assert.equal(overRes.status, 400);
    assert.equal((await overRes.json()).error.code, 'REFUND_AMOUNT_INVALID');

    const partial1 = await fetch(`${baseUrl}/admin/bookings/bk-partial/refund`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 400000, reason: 'Partial refund', idempotencyKey: 'idem-partial-1' }),
    });
    assert.equal(partial1.status, 200);
    const partial1Body = (await partial1.json()).booking;
    assert.equal(partial1Body.paymentStatus, 'PARTIALLY_REFUNDED');
    assert.equal(partial1Body.status, 'CANCELLED');
    assert.equal(partial1Body.refund.totalRefundedPaise, 400000);

    // Duplicate idempotency key does NOT call provider again
    const callsBeforeDup = providerCalls;
    const dupRes = await fetch(`${baseUrl}/admin/bookings/bk-partial/refund`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 400000, reason: 'Partial refund', idempotencyKey: 'idem-partial-1' }),
    });
    assert.equal(dupRes.status, 200);
    assert.equal(providerCalls, callsBeforeDup);

    // Remaining 600,000 paise
    const partial2 = await fetch(`${baseUrl}/admin/bookings/bk-partial/refund`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 600000, reason: 'Remaining refund', idempotencyKey: 'idem-partial-2' }),
    });
    assert.equal(partial2.status, 200);
    const partial2Body = (await partial2.json()).booking;
    assert.equal(partial2Body.paymentStatus, 'REFUNDED');
    assert.equal(partial2Body.refund.totalRefundedPaise, 1000000);

    // Already refunded booking rejected
    const alreadyRes = await fetch(`${baseUrl}/admin/bookings/bk-partial/refund`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ reason: 'Again', idempotencyKey: 'idem-partial-3' }),
    });
    assert.equal(alreadyRes.status, 409);
    assert.equal((await alreadyRes.json()).error.code, 'REFUND_ALREADY_PROCESSED');

    // 3. Provider failure leaves booking in previous status (not REFUNDED)
    seedBooking(repository, {
      bookingId: 'bk-fail',
      status: 'CONFIRMED',
      paymentStatus: 'SIMULATED',
      totalPrice: 20000,
    });
    shouldFailProvider = true;
    const failRes = await fetch(`${baseUrl}/admin/bookings/bk-fail/refund`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ reason: 'Provider down test', idempotencyKey: 'idem-fail-1' }),
    });
    assert.equal(failRes.status, 502);
    assert.equal((await failRes.json()).error.code, 'REFUND_PROVIDER_FAILED');
    const afterFail = await repository.getBooking('bk-fail');
    assert.equal(afterFail.status, 'CONFIRMED');
    assert.equal(afterFail.paymentStatus, 'SIMULATED');
    assert.equal(afterFail.refund.lastFailure.code, 'REFUND_PROVIDER_FAILED');

    // 4. Concurrent refund attempts: only one succeeds
    shouldFailProvider = false;
    seedBooking(repository, {
      bookingId: 'bk-concurrent',
      status: 'CONFIRMED',
      paymentStatus: 'CAPTURED',
      totalPrice: 15000,
    });
    const [c1, c2] = await Promise.all([
      fetch(`${baseUrl}/admin/bookings/bk-concurrent/refund`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ reason: 'Concurrent 1', idempotencyKey: 'idem-conc-1' }),
      }),
      fetch(`${baseUrl}/admin/bookings/bk-concurrent/refund`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ reason: 'Concurrent 2', idempotencyKey: 'idem-conc-2' }),
      }),
    ]);
    const statuses = [c1.status, c2.status].sort();
    assert.deepEqual(statuses, [200, 409]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('availability calendar, occupancy dashboard, and revenue reports calculate accurate UTC metrics', async () => {
  const repository = new MemoryRepository();
  const { baseUrl, close } = await startServer(repository);
  try {
    const adminAuth = await createSessionCookie(repository, {
      userId: 'admin-analytics-1',
      email: 'analytics@elara.test',
      role: 'ADMIN',
      firstName: 'Analytics',
      lastName: 'Admin',
    });

    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const dayAfter = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const futureFar = new Date(Date.now() + 100 * 86400000).toISOString().slice(0, 10);
    const futureTooFar = new Date(Date.now() + 400 * 86400000).toISOString().slice(0, 10);

    // Checked-in booking occupying elara-canopy-suite today
    seedBooking(repository, {
      bookingId: 'bk-an-1',
      roomId: 'elara-canopy-suite',
      roomName: 'The Elara Canopy Suite',
      roomCategory: 'Regular',
      checkIn: today,
      checkOut: dayAfter,
      nights: [today, tomorrow],
      guestCount: 2,
      totalPrice: 48000,
      status: 'CHECKED_IN',
      paymentStatus: 'SIMULATED',
    });
    repository.reservations.set(`elara-canopy-suite#${today}`, { bookingId: 'bk-an-1', status: 'ACTIVE' });
    repository.reservations.set(`elara-canopy-suite#${tomorrow}`, { bookingId: 'bk-an-1', status: 'ACTIVE' });

    // Active hold + expired hold
    seedBooking(repository, {
      bookingId: 'bk-an-hold',
      roomId: 'forest-terrace-king',
      roomName: 'Forest Terrace King',
      checkIn: tomorrow,
      checkOut: dayAfter,
      nights: [tomorrow],
      totalPrice: 18000,
      status: 'PENDING_PAYMENT',
      paymentStatus: 'CREATED',
      holdExpiresAtEpoch: Math.floor(Date.now() / 1000) + 600,
    });
    repository.reservations.set(`forest-terrace-king#${tomorrow}`, {
      bookingId: 'bk-an-hold',
      status: 'HELD',
      holdExpiresAtEpoch: Math.floor(Date.now() / 1000) + 600,
    });
    repository.reservations.set(`forest-terrace-king#${today}`, {
      bookingId: 'bk-expired-hold',
      status: 'HELD',
      holdExpiresAtEpoch: Math.floor(Date.now() / 1000) - 60,
    });

    // Partially refunded cancelled booking
    seedBooking(repository, {
      bookingId: 'bk-an-ref',
      roomId: 'forest-terrace-king',
      roomName: 'Forest Terrace King',
      roomCategory: 'King',
      checkIn: today,
      checkOut: tomorrow,
      nights: [today],
      totalPrice: 18000,
      status: 'CANCELLED',
      paymentStatus: 'PARTIALLY_REFUNDED',
      refund: { totalRefundedPaise: 500000, history: [] },
    });

    // 1. Availability calendar
    const availRes = await fetch(
      `${baseUrl}/admin/availability?from=${today}&to=${dayAfter}&roomId=elara-canopy-suite`,
      { headers: { cookie: adminAuth.cookie } }
    );
    assert.equal(availRes.status, 200);
    const avail = await availRes.json();
    assert.equal(avail.rooms.length, 1);
    assert.equal(avail.rooms[0].cells[0].status, 'CHECKED_IN');
    assert.equal(avail.rooms[0].cells[0].bookingId, 'bk-an-1');

    // Expired hold must show AVAILABLE
    const availBotanical = await (
      await fetch(`${baseUrl}/admin/availability?from=${today}&to=${dayAfter}&roomId=forest-terrace-king`, {
        headers: { cookie: adminAuth.cookie },
      })
    ).json();
    assert.equal(availBotanical.rooms[0].cells[0].status, 'AVAILABLE');
    assert.equal(availBotanical.rooms[0].cells[1].status, 'HELD');

    const badAvailRange = await fetch(`${baseUrl}/admin/availability?from=${today}&to=${futureFar}`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.equal(badAvailRange.status, 400);
    assert.equal((await badAvailRange.json()).error.code, 'REPORT_RANGE_TOO_LARGE');

    // 2. Occupancy dashboard
    const dashRes = await fetch(`${baseUrl}/admin/dashboard`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.equal(dashRes.status, 200);
    const { stats } = await dashRes.json();
    assert.equal(stats.occupiedRoomsToday, 1);
    assert.equal(stats.currentInHouseGuests, 2);
    assert.equal(stats.pendingPaymentHolds, 1);
    assert.ok(Array.isArray(stats.occupancyTrend));
    assert.ok(Array.isArray(stats.roomUtilization));

    // 3. Revenue report
    const revRes = await fetch(
      `${baseUrl}/admin/reports/revenue?from=${today}&to=${dayAfter}&groupBy=room`,
      { headers: { cookie: adminAuth.cookie } }
    );
    assert.equal(revRes.status, 200);
    const { report } = await revRes.json();
    // Gross booked = 4800000 paise (bk-an-1); bk-an-ref is CANCELLED so excluded from grossBooked,
    // Captured = 4800000 + 1800000 = 6600000 paise; Refunded = 500000; Net = 6100000
    assert.equal(report.summary.grossBookedPaise, 4800000);
    assert.equal(report.summary.capturedRevenuePaise, 6600000);
    assert.equal(report.summary.refundedAmountPaise, 500000);
    assert.equal(report.summary.netRevenuePaise, 6100000);
    assert.equal(report.currency, 'INR');

    const badRevRange = await fetch(`${baseUrl}/admin/reports/revenue?from=${today}&to=${futureTooFar}`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.equal(badRevRange.status, 400);
    assert.equal((await badRevRange.json()).error.code, 'REPORT_RANGE_TOO_LARGE');
  } finally {
    await close();
  }
});

test('guest management supports search, redaction, detail, self-protection, and audit logs', async () => {
  const repository = new MemoryRepository();
  const { baseUrl, close } = await startServer(repository);
  try {
    const adminAuth = await createSessionCookie(repository, {
      userId: 'admin-guest-mgr',
      email: 'mgr@elara.test',
      role: 'ADMIN',
      firstName: 'Manager',
      lastName: 'Admin',
    });
    await createSessionCookie(repository, {
      userId: 'guest-mgr-1',
      email: 'kiran@example.com',
      role: 'GUEST',
      firstName: 'Kiran',
      lastName: 'Verma',
      phoneNumber: '+919855555555',
    });
    seedBooking(repository, {
      bookingId: 'bk-guest-1',
      userId: 'guest-mgr-1',
      totalPrice: 20000,
      status: 'CONFIRMED',
      paymentStatus: 'SIMULATED',
    });

    const listRes = await fetch(`${baseUrl}/admin/guests?search=kiran`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.guests.length, 1);
    assert.equal(listData.guests[0].userId, 'guest-mgr-1');
    assert.equal(listData.guests[0].passwordHash, undefined);
    assert.equal(listData.guests[0].bookingCount, 1);
    assert.equal(listData.guests[0].totalCapturedSpendPaise, 2000000);

    const detailRes = await fetch(`${baseUrl}/admin/guests/guest-mgr-1`, {
      headers: { cookie: adminAuth.cookie },
    });
    assert.equal(detailRes.status, 200);
    const { guest } = await detailRes.json();
    assert.equal(guest.bookings.length, 1);
    assert.equal(guest.passwordHash, undefined);

    // Self-suspension is blocked
    const selfSuspend = await fetch(`${baseUrl}/admin/guests/admin-guest-mgr/status`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:5173',
        cookie: adminAuth.cookie,
        'x-csrf-token': adminAuth.csrf,
      },
      body: JSON.stringify({ accountStatus: 'SUSPENDED', reason: 'Self test' }),
    });
    assert.equal(selfSuspend.status, 409);
    assert.equal((await selfSuspend.json()).error.code, 'SELF_STATUS_CHANGE_DENIED');

    // Suspending another guest succeeds and creates audit log
    const suspendRes = await fetch(`${baseUrl}/admin/guests/guest-mgr-1/status`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:5173',
        cookie: adminAuth.cookie,
        'x-csrf-token': adminAuth.csrf,
      },
      body: JSON.stringify({ accountStatus: 'SUSPENDED', reason: 'Policy violation' }),
    });
    assert.equal(suspendRes.status, 200);
    const suspended = (await suspendRes.json()).guest;
    assert.equal(suspended.accountStatus, 'SUSPENDED');
    assert.ok(suspended.auditTimeline.some((log) => log.action === 'USER_STATUS_CHANGE'));
  } finally {
    await close();
  }
});
