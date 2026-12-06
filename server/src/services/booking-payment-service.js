import { randomUUID } from 'node:crypto';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';
import { getNights } from '../utils/dates.js';
import { normalizeRoomPrice } from '../utils/currency.js';

function nowValues(now) {
  const timestamp = now();
  return {
    nowEpoch: Math.floor(timestamp / 1000),
    nowIso: new Date(timestamp).toISOString(),
  };
}

function checkoutDetails(booking) {
  return {
    bookingId: booking.bookingId,
    amount: booking.paymentAmount,
    currency: booking.currency,
    roomName: booking.roomName,
    holdExpiresAt: booking.holdExpiresAt,
  };
}

async function releaseExpiredHolds(repository, booking, nowEpoch) {
  await repository.cleanupExpiredHolds(booking.roomId, booking.nights, nowEpoch);
  return repository.getBooking(booking.bookingId);
}

function assertHoldActive(booking, nowEpoch) {
  if (booking.status === 'EXPIRED' || booking.holdExpiresAtEpoch <= nowEpoch) {
    throw new AppError(
      409,
      'The payment hold expired. The booking was not confirmed; choose the dates again.',
      'PAYMENT_HOLD_EXPIRED'
    );
  }
  if (booking.status !== 'PENDING_PAYMENT') {
    throw new AppError(409, 'This booking is no longer awaiting payment.', 'INVALID_BOOKING_TRANSITION');
  }
}

export async function createBooking(
  repository,
  { roomId, checkIn, checkOut, guests, userId, userSub, profile },
  { holdMinutes = environment.booking.holdMinutes, now = Date.now } = {}
) {
  const nights = getNights(checkIn, checkOut);
  const storedRoom = await repository.getRoom(roomId);
  if (!storedRoom || storedRoom.status !== 'ACTIVE') {
    throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  }
  const room = normalizeRoomPrice(storedRoom);
  const guestCount = Number(guests);
  if (
    !Number.isInteger(guestCount) ||
    guestCount < 1 ||
    guestCount > Math.min(room.maxOccupancy, 12)
  ) {
    throw new AppError(400, 'Guest count exceeds this room capacity.', 'INVALID_GUEST_COUNT');
  }
  let { nowEpoch } = nowValues(now);
  await repository.cleanupExpiredHolds(roomId, nights, nowEpoch);
  const reservations = await repository.getReservations(roomId, nights);
  if (reservations.some((reservation) => reservation.status === 'ACTIVE' || reservation.status === 'HELD')) {
    throw new AppError(409, 'The room is no longer available for these dates.', 'ROOM_UNAVAILABLE');
  }

  const totalPrice = room.pricePerNight * nights.length;
  const paymentAmount = Math.round(totalPrice * 100);
  if (!Number.isSafeInteger(paymentAmount) || paymentAmount < 1) {
    throw new AppError(400, 'The room price cannot be processed.', 'INVALID_PAYMENT_AMOUNT');
  }
  const bookingId = randomUUID();
  const booking = {
    bookingId,
    paymentAttemptId: randomUUID(),
    userId: userId || userSub,
    guest: {
      email: profile?.email || '',
      firstName: profile?.firstName || '',
      lastName: profile?.lastName || '',
    },
    roomId,
    roomName: room.name,
    roomCategory: room.category,
    checkIn,
    checkOut,
    nights,
    guestCount,
    pricePerNight: room.pricePerNight,
    totalPrice,
    currency: room.currency,
    paymentAmount,
    paymentStatus: 'CREATED',
    status: 'PENDING_PAYMENT',
  };

  ({ nowEpoch } = nowValues(now));
  await repository.cleanupExpiredHolds(roomId, nights, nowEpoch);
  const latestReservations = await repository.getReservations(roomId, nights);
  if (latestReservations.some((reservation) => reservation.status === 'ACTIVE' || reservation.status === 'HELD')) {
    throw new AppError(409, 'The room is no longer available for these dates.', 'ROOM_UNAVAILABLE');
  }
  booking.holdExpiresAtEpoch = nowEpoch + holdMinutes * 60;
  booking.holdExpiresAt = new Date(booking.holdExpiresAtEpoch * 1000).toISOString();
  booking.createdAt = new Date(now()).toISOString();
  booking.updatedAt = booking.createdAt;

  const created = await repository.createPendingBooking(booking, nights, nowEpoch);
  return { booking: created, checkout: checkoutDetails(created) };
}

export async function retryBookingPayment(repository, bookingId, userId, { now = Date.now } = {}) {
  let booking = await repository.getBooking(bookingId);
  if (!booking || (booking.userId || booking.userSub) !== userId) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }
  let { nowEpoch } = nowValues(now);
  booking = await releaseExpiredHolds(repository, booking, nowEpoch);
  if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  assertHoldActive(booking, nowEpoch);

  if (booking.paymentStatus === 'CREATED' && booking.paymentAttemptId) {
    return { booking, checkout: checkoutDetails(booking) };
  }
  if (!['FAILED', 'CREATED'].includes(booking.paymentStatus)) {
    throw new AppError(409, 'This booking cannot be retried.', 'INVALID_BOOKING_TRANSITION');
  }

  const previousAttemptId = booking.paymentAttemptId;
  ({ nowEpoch } = nowValues(now));
  booking = await repository.updatePaymentAttempt(
    bookingId,
    randomUUID(),
    nowEpoch,
    previousAttemptId
  );
  return { booking, checkout: checkoutDetails(booking) };
}

export async function simulateBookingPayment(
  repository,
  bookingId,
  userId,
  outcome,
  { now = Date.now } = {}
) {
  if (!['success', 'failure'].includes(outcome)) {
    throw new AppError(400, 'Choose a valid demo payment outcome.', 'INVALID_PAYMENT_OUTCOME');
  }
  let booking = await repository.getBooking(bookingId);
  if (!booking || (booking.userId || booking.userSub) !== userId) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }
  if (outcome === 'success' && booking.status === 'CONFIRMED' && booking.paymentStatus === 'SIMULATED') {
    return booking;
  }

  const { nowEpoch, nowIso } = nowValues(now);
  booking = await releaseExpiredHolds(repository, booking, nowEpoch);
  if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  assertHoldActive(booking, nowEpoch);
  if (booking.paymentStatus !== 'CREATED') {
    throw new AppError(409, 'Retry the demo payment before choosing an outcome.', 'INVALID_BOOKING_TRANSITION');
  }

  if (outcome === 'failure') {
    return repository.markPaymentFailed(bookingId, {
      attemptId: booking.paymentAttemptId,
      failureCode: 'DEMO_PAYMENT_FAILED',
      nowEpoch,
    });
  }

  try {
    const result = await repository.confirmPendingBooking(bookingId, {
      attemptId: booking.paymentAttemptId,
      nowEpoch,
      simulatedAt: nowIso,
    });
    return result.booking;
  } catch (error) {
    if (error.code !== 'BOOKING_CONFLICT') throw error;
    const latest = await repository.getBooking(bookingId);
    if (
      latest?.status === 'CONFIRMED' &&
      latest.paymentStatus === 'SIMULATED' &&
      latest.paymentAttemptId === booking.paymentAttemptId
    ) {
      return latest;
    }
    throw error;
  }
}
