import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryRepository } from '../src/repositories/memory-repository.js';
import {
  cancelBooking,
  getGuestBooking,
  listRooms,
  setRoomStatus,
  updateAdminBooking,
  archiveRoom,
} from '../src/services/hotel-service.js';
import {
  createBooking,
  retryBookingPayment,
  simulateBookingPayment,
} from '../src/services/booking-payment-service.js';
import { getNights } from '../src/utils/dates.js';

function dateOffset(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function request(roomId = 'elara-canopy-suite') {
  return {
    roomId,
    checkIn: dateOffset(20),
    checkOut: dateOffset(22),
    guests: 2,
    userSub: 'guest-sub-1',
    profile: { email: 'guest@example.com', firstName: 'Elara', lastName: 'Guest' },
  };
}

async function startBooking(repository, input = request(), options = {}) {
  return createBooking(repository, input, options);
}

async function completeDemoPayment(repository, booking, outcome = 'success', options = {}) {
  return simulateBookingPayment(repository, booking.bookingId, 'guest-sub-1', outcome, options);
}

test('checkout snapshots the server rate and creates a pending booking without a payment provider', async () => {
  const repository = new MemoryRepository();
  const { booking, checkout } = await startBooking(repository);

  assert.equal(booking.status, 'PENDING_PAYMENT');
  assert.equal(booking.paymentStatus, 'CREATED');
  assert.equal(booking.pricing.roomSubtotal, 126452);
  assert.equal(booking.pricing.taxAmount, 22761);
  assert.equal(booking.pricing.serviceFeeAmount, 6323);
  assert.equal(booking.totalPrice, 155536);
  assert.equal(booking.paymentAmount, 15553600);
  assert.equal(booking.pricePerNight, 63226);
  assert.equal(booking.currency, 'INR');
  assert.equal(booking.nights.length, 2);
  assert.ok(booking.paymentAttemptId);
  assert.equal(checkout.amount, booking.paymentAmount);
  assert.equal(checkout.currency, 'INR');
  assert.equal(checkout.bookingId, booking.bookingId);
  assert.equal('keyId' in checkout, false);
  assert.equal((await repository.getReservations(booking.roomId, booking.nights))[0].status, 'HELD');
});

test('rooms without an explicit INR price are rejected instead of silently converted', async () => {
  for (const currency of [undefined, 'USD']) {
    const repository = new MemoryRepository({ seedRooms: false });
    const legacyRoom = {
      roomId: 'legacy-dollar-suite',
      name: 'Legacy Dollar Suite',
      category: 'Suite',
      pricePerNight: 680,
      currency,
      maxOccupancy: 2,
      status: 'ACTIVE',
    };
    await repository.saveRoom(legacyRoom, { create: true });

    await assert.rejects(
      listRooms(repository, { maxPrice: 63226 }),
      (error) => error.code === 'UNSUPPORTED_ROOM_CURRENCY'
    );
    await assert.rejects(
      startBooking(repository, request(legacyRoom.roomId)),
      (error) => error.code === 'UNSUPPORTED_ROOM_CURRENCY'
    );
    assert.equal((await repository.getRoom(legacyRoom.roomId)).pricePerNight, 680);
  }
});

test('persistence failures leave no booking or room hold', async () => {
  const repository = new MemoryRepository();
  repository.createPendingBooking = async () => {
    throw new Error('Persistence unavailable');
  };
  await assert.rejects(createBooking(repository, request()));
  assert.equal((await repository.getReservations('elara-canopy-suite', [
    ...getNights(request().checkIn, request().checkOut),
  ])).length, 0);
});

test('concurrent attempts cannot hold the same room nights', async () => {
  const repository = new MemoryRepository();
  const results = await Promise.allSettled([
    createBooking(repository, request()),
    createBooking(repository, request()),
  ]);

  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  const rejected = results.find((result) => result.status === 'rejected');
  assert.equal(rejected.reason.code, 'ROOM_UNAVAILABLE');
  assert.equal((await repository.listBookings({ userId: 'guest-sub-1' })).length, 1);
});

test('expired payment holds release all nights and allow another guest to book', async () => {
  const repository = new MemoryRepository();
  let timestamp = Date.now();
  const { booking } = await startBooking(repository, request(), { now: () => timestamp, holdMinutes: 1 });
  timestamp += 61_000;

  await repository.cleanupExpiredHolds(booking.roomId, booking.nights, Math.floor(timestamp / 1000));

  const expired = await repository.getBooking(booking.bookingId);
  assert.equal(expired.status, 'EXPIRED');
  assert.equal(expired.paymentStatus, 'EXPIRED');
  assert.deepEqual(
    (await repository.getReservations(booking.roomId, booking.nights)).map((item) => item.status),
    ['RELEASED', 'RELEASED']
  );
  const replacement = await startBooking(repository, request(), { now: () => timestamp });
  assert.equal(replacement.booking.status, 'PENDING_PAYMENT');
});

test('a demo success cannot confirm a booking after its hold expires', async () => {
  const repository = new MemoryRepository();
  let timestamp = Date.now();
  const { booking } = await startBooking(repository, request(), {
    now: () => timestamp,
    holdMinutes: 1,
  });
  timestamp += 61_000;

  await assert.rejects(
    simulateBookingPayment(repository, booking.bookingId, 'guest-sub-1', 'success', {
      now: () => timestamp,
    }),
    (error) => error.code === 'PAYMENT_HOLD_EXPIRED'
  );
  assert.equal((await repository.getBooking(booking.bookingId)).status, 'EXPIRED');
  assert.deepEqual(
    (await repository.getReservations(booking.roomId, booking.nights)).map((item) => item.status),
    ['RELEASED', 'RELEASED']
  );
});

test('a successful demo outcome confirms the active booking and is idempotent', async () => {
  const repository = new MemoryRepository();
  const { booking } = await startBooking(repository);
  await assert.rejects(
    simulateBookingPayment(repository, booking.bookingId, 'different-guest', 'success'),
    (error) => error.status === 404 && error.code === 'BOOKING_NOT_FOUND'
  );

  const confirmed = await completeDemoPayment(repository, booking);
  const repeated = await completeDemoPayment(repository, booking);

  assert.equal(confirmed.status, 'CONFIRMED');
  assert.equal(confirmed.paymentStatus, 'SIMULATED');
  assert.equal(repeated.paymentAttemptId, booking.paymentAttemptId);
  assert.equal(repeated.simulatedAt, confirmed.simulatedAt);
  assert.deepEqual(
    (await repository.getReservations(booking.roomId, booking.nights)).map((item) => item.status),
    ['ACTIVE', 'ACTIVE']
  );
});

test('a simulated failure keeps the hold, requires a retry, and never confirms the booking', async () => {
  const repository = new MemoryRepository();
  const { booking } = await startBooking(repository);
  const failed = await completeDemoPayment(repository, booking, 'failure');
  assert.equal(failed.status, 'PENDING_PAYMENT');
  assert.equal(failed.paymentStatus, 'FAILED');
  assert.deepEqual(
    (await repository.getReservations(booking.roomId, booking.nights)).map((item) => item.status),
    ['HELD', 'HELD']
  );
  await assert.rejects(
    completeDemoPayment(repository, booking),
    (error) => error.code === 'INVALID_BOOKING_TRANSITION'
  );

  const retried = await retryBookingPayment(repository, booking.bookingId, 'guest-sub-1');
  assert.notEqual(retried.booking.paymentAttemptId, booking.paymentAttemptId);
  assert.equal(retried.booking.paymentStatus, 'CREATED');
  const confirmed = await completeDemoPayment(repository, retried.booking);
  assert.equal(confirmed.status, 'CONFIRMED');
  assert.equal(confirmed.paymentStatus, 'SIMULATED');
});

test('concurrent retries converge on one current payment attempt', async () => {
  const repository = new MemoryRepository();
  const { booking } = await startBooking(repository);
  await completeDemoPayment(repository, booking, 'failure');

  const retries = await Promise.all([
    retryBookingPayment(repository, booking.bookingId, 'guest-sub-1'),
    retryBookingPayment(repository, booking.bookingId, 'guest-sub-1'),
  ]);
  const current = await repository.getBooking(booking.bookingId);

  assert.notEqual(current.paymentAttemptId, booking.paymentAttemptId);
  assert.equal(retries[0].booking.paymentAttemptId, current.paymentAttemptId);
  assert.equal(retries[1].booking.paymentAttemptId, current.paymentAttemptId);
});

test('cancellation is idempotent and releases a pending room hold', async () => {
  const repository = new MemoryRepository();
  const input = request();
  const { booking } = await startBooking(repository, input);

  const cancelled = await cancelBooking(repository, booking.bookingId, input.userSub);
  const repeated = await cancelBooking(repository, booking.bookingId, input.userSub);
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(repeated.status, 'CANCELLED');

  const replacement = await startBooking(repository, input);
  assert.equal(replacement.booking.status, 'PENDING_PAYMENT');
});

test('guest booking reads hide records owned by another guest', async () => {
  const repository = new MemoryRepository();
  const { booking } = await startBooking(repository);

  await assert.rejects(
    getGuestBooking(repository, booking.bookingId, 'different-sub'),
    (error) => error.status === 404 && error.code === 'BOOKING_NOT_FOUND'
  );
});

test('archiving a room preserves existing confirmed reservation history', async () => {
  const repository = new MemoryRepository();
  const { booking } = await startBooking(repository);
  await completeDemoPayment(repository, booking);

  await archiveRoom(repository, booking.roomId);

  assert.equal((await repository.getBooking(booking.bookingId)).status, 'CONFIRMED');
  assert.equal((await repository.getRoom(booking.roomId)).status, 'ARCHIVED');
});

test('room status can be restored without deleting the room record', async () => {
  const repository = new MemoryRepository();
  await setRoomStatus(repository, 'forest-terrace-king', 'ARCHIVED');
  const restored = await setRoomStatus(repository, 'forest-terrace-king', 'ACTIVE');

  assert.equal(restored.status, 'ACTIVE');
  assert.equal((await repository.getRoom('forest-terrace-king')).status, 'ACTIVE');
});

test('admin can cancel pending payments but cannot complete unpaid bookings', async () => {
  const repository = new MemoryRepository();
  const { booking } = await startBooking(repository);

  await assert.rejects(
    updateAdminBooking(repository, booking.bookingId, 'COMPLETED'),
    (error) => error.code === 'INVALID_BOOKING_TRANSITION'
  );
  const cancelled = await updateAdminBooking(repository, booking.bookingId, 'CANCELLED');
  assert.equal(cancelled.status, 'CANCELLED');
  assert.deepEqual(
    (await repository.getReservations(booking.roomId, booking.nights)).map((item) => item.status),
    ['RELEASED', 'RELEASED']
  );
});

test('admin booking management completes only a confirmed checked-out stay', async () => {
  const repository = new MemoryRepository();
  const { booking } = await startBooking(repository);
  await completeDemoPayment(repository, booking);
  await assert.rejects(
    updateAdminBooking(repository, booking.bookingId, 'COMPLETED'),
    (error) => error.code === 'STAY_NOT_COMPLETED'
  );

  repository.bookings.set('checked-out-booking', {
    bookingId: 'checked-out-booking',
    roomId: 'elara-canopy-suite',
    checkIn: dateOffset(-3),
    checkOut: dateOffset(-1),
    status: 'CONFIRMED',
    paymentStatus: 'CAPTURED',
    createdAt: new Date().toISOString(),
  });
  const completed = await updateAdminBooking(repository, 'checked-out-booking', 'COMPLETED');

  assert.equal(completed.status, 'COMPLETED');
});

test('date validation rejects past check-in and stays over the transaction limit', () => {
  assert.throws(
    () => getNights(dateOffset(-1), dateOffset(1)),
    (error) => error.code === 'CHECK_IN_NOT_FUTURE'
  );
  assert.throws(
    () => getNights(dateOffset(1), dateOffset(101)),
    (error) => error.code === 'STAY_TOO_LONG'
  );
});

test('unsupported demo outcomes are rejected without changing the pending booking', async () => {
  const repository = new MemoryRepository();
  const { booking } = await startBooking(repository);

  await assert.rejects(
    simulateBookingPayment(repository, booking.bookingId, 'guest-sub-1', 'captured'),
    (error) => error.code === 'INVALID_PAYMENT_OUTCOME'
  );
  assert.equal((await repository.getBooking(booking.bookingId)).status, 'PENDING_PAYMENT');
});
