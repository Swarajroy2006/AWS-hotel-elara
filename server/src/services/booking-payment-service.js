import { randomUUID } from 'node:crypto';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';
import { getNights } from '../utils/dates.js';
import { normalizeRoomPrice } from '../utils/currency.js';
import { sendBookingConfirmation } from './email-service.js';
import { razorpayService } from './razorpay-service.js';

function nowValues(now) {
  const timestamp = now();
  return {
    nowEpoch: Math.floor(timestamp / 1000),
    nowIso: new Date(timestamp).toISOString(),
  };
}

function checkoutDetails(booking, paymentService, profile = {}) {
  return {
    keyId: paymentService.getCheckoutKeyId(),
    orderId: booking.razorpayOrderId,
    amount: booking.paymentAmount,
    currency: booking.currency,
    name: 'Hotel Elara',
    description: `Stay at ${booking.roomName}`,
    bookingId: booking.bookingId,
    prefill: {
      name: [profile.firstName, profile.lastName].filter(Boolean).join(' '),
      email: profile.email || booking.guest?.email || '',
      contact: profile.phoneNumber || '',
    },
  };
}

function assertPaymentMatchesBooking(payment, booking, paymentId, orderId) {
  if (
    payment?.id !== paymentId ||
    payment.order_id !== orderId ||
    payment.amount !== booking.paymentAmount ||
    payment.currency !== booking.currency
  ) {
    throw new AppError(409, 'The Razorpay payment does not match this booking.', 'PAYMENT_MISMATCH');
  }
}

function paymentFailureCode(payment) {
  return typeof payment?.error_code === 'string' && /^[A-Z0-9_]{1,64}$/.test(payment.error_code)
    ? payment.error_code
    : 'PAYMENT_FAILED';
}

async function notifySafely(sender, booking) {
  try {
    await sender({
      to: booking.guest?.email,
      firstName: booking.guest?.firstName,
      booking,
    });
  } catch (error) {
    console.warn('Booking confirmation email notification failed.', {
      code: error?.code,
      name: error?.name,
    });
  }
}

async function releaseExpiredHolds(repository, booking, nowEpoch) {
  await repository.cleanupExpiredHolds(booking.roomId, booking.nights, nowEpoch);
  return repository.getBooking(booking.bookingId);
}

function assertHoldActive(booking, nowEpoch) {
  if (
    booking.status === 'EXPIRED' ||
    booking.holdExpiresAtEpoch <= nowEpoch
  ) {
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
  {
    paymentService = razorpayService,
    holdMinutes = environment.payment.holdMinutes,
    now = Date.now,
  } = {}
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
  if (!Number.isSafeInteger(paymentAmount) || paymentAmount < 100) {
    throw new AppError(400, 'The room price cannot be processed as a Test Mode payment.', 'INVALID_PAYMENT_AMOUNT');
  }
  const bookingId = randomUUID();
  const booking = {
    bookingId,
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
  const receipt = `${bookingId.slice(0, 20)}-${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const order = await paymentService.createOrder({
    amount: paymentAmount,
    currency: booking.currency,
    receipt,
    bookingId,
  });
  const persistedAt = nowValues(now);
  nowEpoch = persistedAt.nowEpoch;
  await repository.cleanupExpiredHolds(roomId, nights, nowEpoch);
  const latestReservations = await repository.getReservations(roomId, nights);
  if (latestReservations.some((reservation) => reservation.status === 'ACTIVE' || reservation.status === 'HELD')) {
    throw new AppError(409, 'The room is no longer available for these dates.', 'ROOM_UNAVAILABLE');
  }
  booking.holdExpiresAtEpoch = nowEpoch + holdMinutes * 60;
  booking.holdExpiresAt = new Date(booking.holdExpiresAtEpoch * 1000).toISOString();
  booking.createdAt = persistedAt.nowIso;
  booking.updatedAt = persistedAt.nowIso;
  booking.razorpayOrderId = order.id;
  booking.razorpayOrderIds = [order.id];

  const created = await repository.createPendingBooking(booking, nights, nowEpoch);
  return {
    booking: created,
    checkout: checkoutDetails(created, paymentService, profile),
  };
}

export async function retryBookingPayment(
  repository,
  bookingId,
  userId,
  { paymentService = razorpayService, now = Date.now } = {}
) {
  let booking = await repository.getBooking(bookingId);
  if (!booking || (booking.userId || booking.userSub) !== userId) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }
  let { nowEpoch } = nowValues(now);
  booking = await releaseExpiredHolds(repository, booking, nowEpoch);
  if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  assertHoldActive(booking, nowEpoch);

  if (booking.paymentStatus === 'CREATED' && booking.razorpayOrderId) {
    return { booking, checkout: checkoutDetails(booking, paymentService, booking.guest) };
  }
  if (!['FAILED', 'CREATED'].includes(booking.paymentStatus)) {
    throw new AppError(409, 'This booking cannot be retried.', 'INVALID_BOOKING_TRANSITION');
  }

  const receipt = `${bookingId.slice(0, 20)}-${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const order = await paymentService.createOrder({
    amount: booking.paymentAmount,
    currency: booking.currency,
    receipt,
    bookingId,
  });
  ({ nowEpoch } = nowValues(now));
  booking = await repository.updatePaymentOrder(
    bookingId,
    order.id,
    nowEpoch,
    booking.razorpayOrderId
  );
  return { booking, checkout: checkoutDetails(booking, paymentService, booking.guest) };
}

export async function verifyBookingPayment(
  repository,
  bookingId,
  userId,
  { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature },
  {
    paymentService = razorpayService,
    emailSender = sendBookingConfirmation,
    now = Date.now,
  } = {}
) {
  let booking = await repository.getBooking(bookingId);
  if (!booking || (booking.userId || booking.userSub) !== userId) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }
  if (booking.razorpayOrderId !== orderId) {
    throw new AppError(409, 'The Razorpay order does not match this booking.', 'PAYMENT_MISMATCH');
  }
  if (!paymentService.verifyCheckoutSignature(orderId, paymentId, signature)) {
    throw new AppError(400, 'Razorpay payment signature is invalid.', 'INVALID_PAYMENT_SIGNATURE');
  }
  const payment = await paymentService.fetchPayment(paymentId);
  assertPaymentMatchesBooking(payment, booking, paymentId, orderId);

  const { nowEpoch, nowIso } = nowValues(now);
  if (payment.status !== 'captured' || payment.captured !== true) {
    if (payment.status === 'failed' && booking.status === 'PENDING_PAYMENT') {
      await repository.cleanupExpiredHolds(booking.roomId, booking.nights, nowEpoch);
      booking = await repository.getBooking(bookingId);
      if (booking?.status === 'PENDING_PAYMENT' && booking.holdExpiresAtEpoch > nowEpoch) {
        await repository.markPaymentFailed(bookingId, {
          orderId,
          paymentId,
          failureCode: paymentFailureCode(payment),
          nowEpoch,
        });
      }
    }
    throw new AppError(
      409,
      'Razorpay has not captured this payment. The booking remains unconfirmed.',
      'PAYMENT_NOT_CAPTURED'
    );
  }

  if (booking.status === 'CONFIRMED' && booking.razorpayPaymentId === paymentId) return booking;
  booking = await releaseExpiredHolds(repository, booking, nowEpoch);
  if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  if (booking.status === 'EXPIRED' || booking.status === 'CANCELLED') {
    await repository.recordLatePaymentCapture(bookingId, { orderId, paymentId, capturedAt: nowIso });
    throw new AppError(
      409,
      'The payment was captured after the room hold ended. The booking was not confirmed.',
      'PAYMENT_HOLD_EXPIRED'
    );
  }
  assertHoldActive(booking, nowEpoch);

  let result;
  try {
    result = await repository.confirmPendingBooking(bookingId, {
      orderId,
      paymentId,
      nowEpoch,
      capturedAt: nowIso,
    });
  } catch (error) {
    if (error.code !== 'BOOKING_CONFLICT') throw error;
    const latest = await repository.getBooking(bookingId);
    if (latest?.status === 'CONFIRMED' && latest.razorpayPaymentId === paymentId) {
      return latest;
    }
    throw error;
  }
  if (result.transitioned) await notifySafely(emailSender, result.booking);
  return result.booking;
}

export async function createAdminTestPaymentOrder(
  amount,
  admin,
  { paymentService = razorpayService, requestId } = {}
) {
  const paymentAmount = amount * 100;
  if (!Number.isSafeInteger(amount) || amount < 1 || !Number.isSafeInteger(paymentAmount)) {
    throw new AppError(400, 'Enter a valid whole amount in INR.', 'INVALID_PAYMENT_AMOUNT');
  }

  const testPaymentId = randomUUID();
  const order = await paymentService.createOrder({
    amount: paymentAmount,
    currency: 'INR',
    receipt: `admin-${testPaymentId.replace(/-/g, '')}`,
    testPaymentId,
    requestId,
  });
  return {
    keyId: paymentService.getCheckoutKeyId(),
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    name: 'Hotel Elara',
    description: 'Admin Razorpay Test Mode payment',
    prefill: {
      name: [admin.firstName, admin.lastName].filter(Boolean).join(' '),
      email: admin.email || '',
      contact: admin.phoneNumber || '',
    },
  };
}

export async function verifyAdminTestPayment(
  { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature },
  { paymentService = razorpayService } = {}
) {
  if (!paymentService.verifyCheckoutSignature(orderId, paymentId, signature)) {
    throw new AppError(400, 'Razorpay payment signature is invalid.', 'INVALID_PAYMENT_SIGNATURE');
  }

  const order = await paymentService.fetchOrder(orderId);
  if (
    order?.id !== orderId ||
    order.notes?.purpose !== 'admin-test' ||
    !Number.isSafeInteger(order.amount) ||
    order.amount < 1 ||
    order.currency !== 'INR'
  ) {
    throw new AppError(409, 'The Razorpay order does not match an admin test payment.', 'PAYMENT_MISMATCH');
  }

  const payment = await paymentService.fetchPayment(paymentId);
  assertPaymentMatchesBooking(payment, {
    paymentAmount: order.amount,
    currency: order.currency,
  }, paymentId, orderId);
  if (payment.status !== 'captured' || payment.captured !== true) {
    throw new AppError(409, 'Razorpay has not captured this payment.', 'PAYMENT_NOT_CAPTURED');
  }
  return {
    paymentId,
    amount: payment.amount,
    currency: payment.currency,
    status: 'CAPTURED',
  };
}

export async function processRazorpayWebhook(
  repository,
  eventId,
  event,
  { paymentService = razorpayService, emailSender = sendBookingConfirmation, now = Date.now } = {}
) {
  if (await repository.hasWebhookEvent(eventId)) return { duplicate: true, processed: false };

  const eventType = event?.event;
  if (!['payment.captured', 'payment.failed'].includes(eventType)) {
    const recorded = await repository.recordWebhookEvent(eventId, {
      eventId,
      eventType: typeof eventType === 'string' ? eventType : 'unknown',
      processedAt: new Date(now()).toISOString(),
    });
    return { duplicate: !recorded, processed: false };
  }

  const entity = event?.payload?.payment?.entity;
  if (
    !entity ||
    typeof entity.id !== 'string' ||
    typeof entity.order_id !== 'string' ||
    !Number.isSafeInteger(entity.amount) ||
    typeof entity.currency !== 'string'
  ) {
    throw new AppError(400, 'Razorpay webhook payment data is invalid.', 'INVALID_PAYMENT_WEBHOOK');
  }
  const booking = await repository.findBookingByOrderId(entity.order_id);
  if (!booking) {
    throw new AppError(
      503,
      'The booking for this Razorpay order is not available yet. Razorpay may retry this webhook.',
      'PAYMENT_ORDER_NOT_FOUND'
    );
  }
  if (
    booking.razorpayOrderId !== entity.order_id ||
    booking.paymentAmount !== entity.amount ||
    booking.currency !== entity.currency
  ) {
    console.warn('Razorpay webhook did not match the stored booking.', { eventId, bookingId: booking.bookingId });
    const recorded = await repository.recordWebhookEvent(eventId, {
      eventId,
      eventType,
      bookingId: booking.bookingId,
      processedAt: new Date(now()).toISOString(),
    });
    return { duplicate: !recorded, processed: false };
  }

  const payment = await paymentService.fetchPayment(entity.id);
  try {
    assertPaymentMatchesBooking(payment, booking, entity.id, entity.order_id);
  } catch (error) {
    if (error.code !== 'PAYMENT_MISMATCH') throw error;
    console.warn('Razorpay API payment details did not match the stored booking.', {
      eventId,
      bookingId: booking.bookingId,
    });
    const recorded = await repository.recordWebhookEvent(eventId, {
      eventId,
      eventType,
      bookingId: booking.bookingId,
      paymentId: entity.id,
      processedAt: new Date(now()).toISOString(),
    });
    return { duplicate: !recorded, processed: false };
  }

  const { nowEpoch, nowIso } = nowValues(now);
  let processed = false;
  if (payment.status === 'captured' && payment.captured === true) {
    let current = await releaseExpiredHolds(repository, booking, nowEpoch);
    if (current?.status === 'PENDING_PAYMENT' && current.holdExpiresAtEpoch > nowEpoch) {
      const result = await repository.confirmPendingBooking(current.bookingId, {
        orderId: entity.order_id,
        paymentId: entity.id,
        nowEpoch,
        capturedAt: nowIso,
      });
      processed = true;
      if (result.transitioned) await notifySafely(emailSender, result.booking);
    } else if (['EXPIRED', 'CANCELLED'].includes(current?.status)) {
      await repository.recordLatePaymentCapture(current.bookingId, {
        orderId: entity.order_id,
        paymentId: entity.id,
        capturedAt: nowIso,
      });
    } else if (current?.status === 'CONFIRMED' && current.razorpayPaymentId === entity.id) {
      processed = true;
    }
  } else if (
    payment.status === 'failed' &&
    eventType === 'payment.failed'
  ) {
    const current = await releaseExpiredHolds(repository, booking, nowEpoch);
    if (current?.status === 'PENDING_PAYMENT' && current.holdExpiresAtEpoch > nowEpoch) {
      try {
        await repository.markPaymentFailed(current.bookingId, {
          orderId: entity.order_id,
          paymentId: entity.id,
          failureCode: paymentFailureCode(payment),
          nowEpoch,
        });
        processed = true;
      } catch (error) {
        if (error.code !== 'BOOKING_CONFLICT') throw error;
      }
    }
  }

  const recorded = await repository.recordWebhookEvent(eventId, {
    eventId,
    eventType,
    bookingId: booking.bookingId,
    orderId: entity.order_id,
    paymentId: entity.id,
    processedAt: nowIso,
  });
  return { duplicate: !recorded, processed };
}
