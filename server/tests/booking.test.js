import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryRepository } from '../src/repositories/memory-repository.js';
import {
  archiveRoom,
  cancelBooking,
  createBooking,
  createRoom,
  getGuestBooking,
  listRooms,
  setRoomStatus,
  updateAdminBooking,
  updateRoom,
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
  assert.equal(booking.totalPrice, 126452);
  assert.equal(booking.pricePerNight, 63226);
  assert.equal(booking.currency, 'INR');
  assert.equal(booking.nights.length, 2);
});

test('legacy USD room prices are converted for listings and new bookings without mutating storage', async () => {
  const repository = new MemoryRepository({ seedRooms: false });
  const legacyRoom = {
    roomId: 'legacy-dollar-suite',
    name: 'Legacy Dollar Suite',
    category: 'Suite',
    pricePerNight: 680,
    maxOccupancy: 2,
    status: 'ACTIVE',
  };
  await repository.saveRoom(legacyRoom, { create: true });

  const [listedRoom] = await listRooms(repository, { maxPrice: 63226 });
  const booking = await createBooking(repository, request(legacyRoom.roomId));

  assert.equal(listedRoom.pricePerNight, 63226);
  assert.equal(listedRoom.currency, 'INR');
  assert.equal(booking.pricePerNight, 63226);
  assert.equal(booking.currency, 'INR');
  assert.equal((await repository.getRoom(legacyRoom.roomId)).pricePerNight, 680);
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

test('admin room management creates and edits room records', async () => {
  const repository = new MemoryRepository();
  const created = await createRoom(repository, {
    name: 'Operations Test Suite',
    category: 'Test',
    description: 'A room for checking admin inventory actions.',
    pricePerNight: 240,
    maxOccupancy: 2,
    bedType: 'King',
    numberOfBeds: 1,
    roomSizeSqFt: 400,
    amenities: [],
    features: [],
  });
  const updated = await updateRoom(repository, created.roomId, {
    ...created,
    name: 'Updated Operations Suite',
  });

  assert.equal(created.status, 'ACTIVE');
  assert.equal(updated.name, 'Updated Operations Suite');
  assert.equal(updated.currency, 'INR');
  assert.equal(updated.pricePerNight, 240);
  assert.equal((await repository.getRoom(created.roomId)).name, 'Updated Operations Suite');
});

test('admin booking management cancels eligible stays and completes checked-out stays', async () => {
  const repository = new MemoryRepository();
  const futureBooking = await createBooking(repository, request());

  await assert.rejects(
    updateAdminBooking(repository, futureBooking.bookingId, 'COMPLETED'),
    (error) => error.code === 'STAY_NOT_COMPLETED'
  );
  const cancelled = await updateAdminBooking(repository, futureBooking.bookingId, 'CANCELLED');
  assert.equal(cancelled.status, 'CANCELLED');

  const checkedOutBooking = {
    bookingId: 'checked-out-booking',
    roomId: 'elara-canopy-suite',
    checkIn: dateOffset(-3),
    checkOut: dateOffset(-1),
    status: 'CONFIRMED',
    createdAt: new Date().toISOString(),
  };
  await repository.createBooking(checkedOutBooking, []);
  const completed = await updateAdminBooking(repository, checkedOutBooking.bookingId, 'COMPLETED');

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

test('booking email notifications are not duplicated and do not roll back successful bookings', async () => {
  const repository = new MemoryRepository();
  const deliveries = [];
  let shouldFail = false;
  const emailSender = async (message) => {
    if (shouldFail) throw new Error('SMTP unavailable');
    deliveries.push(message);
    return { accepted: [message.to], messageId: 'email-test' };
  };

  const booking = await createBooking(repository, request(), { emailSender });
  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].booking.bookingId, booking.bookingId);

  shouldFail = true;
  const cancelled = await cancelBooking(repository, booking.bookingId, 'guest-sub-1', { emailSender });
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal((await repository.getBooking(booking.bookingId)).status, 'CANCELLED');

  const repeated = await cancelBooking(repository, booking.bookingId, 'guest-sub-1', { emailSender });
  assert.equal(repeated.status, 'CANCELLED');
  assert.equal(deliveries.length, 1);
});
