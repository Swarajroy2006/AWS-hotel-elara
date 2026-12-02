import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryRepository } from '../src/repositories/memory-repository.js';
import {
  archiveRoom,
  cancelBooking,
  createBooking,
  getGuestBooking,
  setRoomStatus,
} from '../src/services/hotel-service.js';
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

test('booking snapshots the server rate and nights', async () => {
  const repository = new MemoryRepository();
  const booking = await createBooking(repository, request());

  assert.equal(booking.status, 'CONFIRMED');
  assert.equal(booking.totalPrice, 1360);
  assert.equal(booking.pricePerNight, 680);
  assert.equal(booking.nights.length, 2);
});

test('concurrent attempts cannot reserve the same room nights', async () => {
  const repository = new MemoryRepository();
  const results = await Promise.allSettled([
    createBooking(repository, request()),
    createBooking(repository, request()),
  ]);

  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  const rejected = results.find((result) => result.status === 'rejected');
  assert.equal(rejected.reason.code, 'ROOM_UNAVAILABLE');
});

test('cancellation is idempotent and releases each reserved night', async () => {
  const repository = new MemoryRepository();
  const input = request();
  const booking = await createBooking(repository, input);

  const cancelled = await cancelBooking(repository, booking.bookingId, input.userSub);
  const repeated = await cancelBooking(repository, booking.bookingId, input.userSub);
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(repeated.status, 'CANCELLED');

  const replacement = await createBooking(repository, input);
  assert.equal(replacement.status, 'CONFIRMED');
});

test('guest booking reads hide records owned by another guest', async () => {
  const repository = new MemoryRepository();
  const booking = await createBooking(repository, request());

  await assert.rejects(
    getGuestBooking(repository, booking.bookingId, 'different-sub'),
    (error) => error.status === 404 && error.code === 'BOOKING_NOT_FOUND'
  );
});

test('archiving a room preserves existing reservation history', async () => {
  const repository = new MemoryRepository();
  const booking = await createBooking(repository, request());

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
