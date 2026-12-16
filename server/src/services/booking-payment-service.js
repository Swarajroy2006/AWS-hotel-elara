import { randomUUID } from 'node:crypto';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';
import { getHotelTodayISODate, getNights } from '../utils/dates.js';
import { normalizeRoomPrice } from '../utils/currency.js';
import { errorFields, logger } from '../utils/logger.js';
import { getRequestId } from '../observability/request-context.js';
import {
  metricsRegistry,
  recordBookingMetric,
  recordPaymentMetric,
} from '../observability/metrics.js';
import { triggerAlertSafely } from '../observability/alerts.js';
import {
  buildCancellationPolicy,
  calculateBookingPricing,
  createTimelineEvent,
  generateInvoiceId,
  getBookingRoomNights,
  getBookingRooms,
  normalizeBookingRecord,
} from './booking-domain.js';
import {
  sendBookingConfirmation,
  sendBookingModification,
  sendBookingReminder,
} from './email-service.js';
import { enqueueEmailEvent } from './email-outbox-service.js';
import { razorpayService } from './razorpay-service.js';

function nowValues(now) {
  const timestamp = now();
  return {
    nowEpoch: Math.floor(timestamp / 1000),
    nowIso: new Date(timestamp).toISOString(),
  };
}

function checkoutDetails(booking, paymentService = null, profile = {}) {
  const base = {
    orderId: booking.razorpayOrderId || booking.paymentAttemptId,
    amount: booking.paymentAmount,
    currency: booking.currency,
    roomName: booking.roomName,
    holdExpiresAt: booking.holdExpiresAt,
    pricing: booking.pricing,
    rooms: booking.rooms,
    name: 'Hotel Elara',
    description: `Stay at ${booking.roomName}`,
    bookingId: booking.bookingId,
  };
  if (paymentService) {
    return {
      ...base,
      keyId: paymentService.getCheckoutKeyId(),
      prefill: {
        name: [profile?.firstName, profile?.lastName].filter(Boolean).join(' '),
        email: profile?.email || booking.guest?.email || '',
        contact: profile?.phoneNumber || '',
      },
    };
  }
  return base;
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

async function notifySafely(sender, message) {
  try {
    const payload = message?.guest
      ? {
          to: message.guest?.email,
          firstName: message.guest?.firstName,
          booking: message,
        }
      : message;
    await sender(payload);
    return { status: 'SENT' };
  } catch (error) {
    logger.warn('booking.email_notification_failed', errorFields(error));
    return { status: 'FAILED', error };
  }
}

async function notifyBooking(repository, eventType, booking, sender = null, payload = {}) {
  if (sender) return notifySafely(sender, { to: booking.guest?.email, firstName: booking.guest?.firstName, booking, ...payload });
  return enqueueEmailEvent(repository, { eventType, aggregateType: 'BOOKING', aggregateId: booking.bookingId, userId: booking.userId || booking.userSub, recipientEmail: booking.guest?.email, recipientName: [booking.guest?.firstName, booking.guest?.lastName].filter(Boolean).join(' ') || 'Guest', idempotencyKey: `${eventType}:${booking.bookingId}`, payload: { booking, ...payload }, priority: 'HIGH' });
}

async function releaseExpiredHolds(repository, booking, nowEpoch) {
  const rooms = getBookingRooms(booking);
  const roomIds = rooms.map((room) => room.roomId).filter(Boolean);
  await repository.cleanupExpiredHolds(roomIds, booking.nights || [], nowEpoch);
  const latest = await repository.getBooking(booking.bookingId);
  if (booking.status === 'PENDING_PAYMENT' && latest?.status === 'EXPIRED') {
    recordBookingMetric('booking_hold_expired_total', { outcome: 'expired' });
    recordBookingMetric('bookings_expired_total', { booking_status: 'EXPIRED', payment_status: 'EXPIRED' });
    recordPaymentMetric('payment_hold_expired_total', {
      provider: booking.razorpayOrderId ? 'razorpay_test' : 'simulation',
      payment_status: 'EXPIRED',
    });
  }
  return latest;
}

function maybeAlertFailedPayments(provider, failureCode) {
  const totalFailed = metricsRegistry.getCounterTotal('payment_failure_total');
  if (totalFailed >= environment.observability.failedPaymentThreshold) {
    triggerAlertSafely({
      alertName: 'failed_payment_threshold',
      severity: 'warning',
      metricValue: totalFailed,
      threshold: environment.observability.failedPaymentThreshold,
      dedupeKey: provider,
      remediationHint: 'Review /api/admin/operations/failed-payments and filter by failureCode.',
      metadata: { provider, failureCode },
    });
  }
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

/**
 * Resolves and validates rooms, guest counts (adults/children), and server-side room rates.
 */
async function resolveAndValidateRooms(repository, input, nights) {
  const rawRooms = Array.isArray(input.rooms) && input.rooms.length > 0
    ? input.rooms
    : input.roomId
      ? [{ roomId: input.roomId, quantity: 1 }]
      : [];

  if (rawRooms.length === 0) {
    throw new AppError(400, 'Select at least one room to book.', 'INVALID_ROOM_SELECTION');
  }

  const seenRoomIds = new Set();
  for (const item of rawRooms) {
    if (seenRoomIds.has(item.roomId)) {
      throw new AppError(
        400,
        `Room "${item.roomId}" cannot be selected multiple times in the same booking.`,
        'DUPLICATE_ROOM_SELECTION'
      );
    }
    seenRoomIds.add(item.roomId);
    if (item.quantity !== undefined && Number(item.quantity) !== 1) {
      throw new AppError(
        400,
        'Each suite has a single unit available; quantity must be 1.',
        'INVALID_ROOM_QUANTITY'
      );
    }
  }

  const storedRooms = await Promise.all(rawRooms.map((item) => repository.getRoom(item.roomId)));
  const normalizedRooms = storedRooms.map((storedRoom) => {
    if (!storedRoom || storedRoom.status !== 'ACTIVE') {
      throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
    }
    return normalizeRoomPrice(storedRoom);
  });

  const totalCapacity = normalizedRooms.reduce(
    (sum, room) => sum + Math.min(Number(room.maxOccupancy || 1), 12),
    0
  );

  const hasPerRoomGuests = rawRooms.some(
    (item) => item.adults !== undefined || item.children !== undefined || item.guests !== undefined
  );

  let totalAdults = 0;
  let totalChildren = 0;
  const resolvedRooms = [];

  if (hasPerRoomGuests) {
    for (let i = 0; i < rawRooms.length; i += 1) {
      const item = rawRooms[i];
      const room = normalizedRooms[i];
      const maxRoomCap = Math.min(Number(room.maxOccupancy || 1), 12);

      const adults = item.adults !== undefined
        ? Number(item.adults)
        : item.guests !== undefined
          ? Number(item.guests)
          : 1;
      const children = item.children !== undefined ? Number(item.children) : 0;

      if (!Number.isInteger(adults) || adults < 1 || !Number.isInteger(children) || children < 0) {
        throw new AppError(
          400,
          'Each room must have at least 1 adult and a valid non-negative number of children.',
          'INVALID_GUEST_COUNT'
        );
      }

      const roomGuests = adults + children;
      if (roomGuests > maxRoomCap) {
        throw new AppError(
          400,
          `Guest count (${roomGuests}) exceeds ${room.name} capacity of ${maxRoomCap}.`,
          'INVALID_GUEST_COUNT'
        );
      }

      totalAdults += adults;
      totalChildren += children;
      resolvedRooms.push({
        roomId: room.roomId,
        roomName: room.name,
        roomCategory: room.category,
        quantity: 1,
        guestCount: roomGuests,
        adults,
        children,
        pricePerNight: room.pricePerNight,
        nightlySubtotal: room.pricePerNight,
        roomSubtotal: room.pricePerNight * nights.length,
        currency: room.currency,
        maxOccupancy: room.maxOccupancy,
      });
    }
  } else {
    const requestedAdults =
      input.adults !== undefined
        ? Number(input.adults)
        : input.guests !== undefined
          ? Number(input.guests)
          : 1;
    const requestedChildren = input.children !== undefined ? Number(input.children) : 0;

    if (
      !Number.isInteger(requestedAdults) ||
      requestedAdults < 1 ||
      !Number.isInteger(requestedChildren) ||
      requestedChildren < 0
    ) {
      throw new AppError(
        400,
        'At least 1 adult is required and children must be a non-negative integer.',
        'INVALID_GUEST_COUNT'
      );
    }

    const totalGuests = requestedAdults + requestedChildren;
    if (totalGuests < 1 || totalGuests > totalCapacity) {
      throw new AppError(400, 'Guest count exceeds selected room capacity.', 'INVALID_GUEST_COUNT');
    }
    if (requestedAdults < 1) {
      throw new AppError(400, 'At least 1 adult is required.', 'INVALID_GUEST_COUNT');
    }

    // Distribute guests across selected rooms within each room's maxOccupancy
    let remainingAdults = requestedAdults;
    let remainingChildren = requestedChildren;
    for (let i = 0; i < normalizedRooms.length; i += 1) {
      const room = normalizedRooms[i];
      const maxRoomCap = Math.min(Number(room.maxOccupancy || 1), 12);
      const isLast = i === normalizedRooms.length - 1;

      const roomAdults = isLast
        ? Math.min(remainingAdults, maxRoomCap)
        : Math.min(remainingAdults, Math.max(1, Math.min(maxRoomCap, remainingAdults - (normalizedRooms.length - 1 - i))));
      remainingAdults -= roomAdults;

      const remainingCap = Math.max(0, maxRoomCap - roomAdults);
      const roomChildren = Math.min(remainingChildren, remainingCap);
      remainingChildren -= roomChildren;

      const roomGuests = roomAdults + roomChildren;
      totalAdults += roomAdults;
      totalChildren += roomChildren;
      resolvedRooms.push({
        roomId: room.roomId,
        roomName: room.name,
        roomCategory: room.category,
        quantity: 1,
        guestCount: roomGuests,
        adults: roomAdults,
        children: roomChildren,
        pricePerNight: room.pricePerNight,
        nightlySubtotal: room.pricePerNight,
        roomSubtotal: room.pricePerNight * nights.length,
        currency: room.currency,
        maxOccupancy: room.maxOccupancy,
      });
    }

    if (remainingAdults > 0 || remainingChildren > 0) {
      throw new AppError(400, 'Guest count exceeds selected room capacity.', 'INVALID_GUEST_COUNT');
    }
  }

  return {
    rooms: resolvedRooms,
    adults: totalAdults,
    children: totalChildren,
    guestCount: totalAdults + totalChildren,
  };
}

function buildRoomNights(rooms, nights) {
  const pairs = [];
  for (const room of rooms) {
    for (const date of nights) {
      pairs.push({ roomId: room.roomId, date });
    }
  }
  return pairs;
}

function formatRoomTitle(rooms) {
  if (rooms.length === 1) return rooms[0].roomName;
  return `${rooms[0].roomName} + ${rooms.length - 1} more`;
}

/**
 * Computes a server-side booking quote without creating a hold.
 */
export async function quoteBooking(
  repository,
  input,
  { now = Date.now, ignoreBookingId = null } = {}
) {
  const nights = getNights(input.checkIn, input.checkOut);
  const { rooms, adults, children, guestCount } = await resolveAndValidateRooms(
    repository,
    input,
    nights
  );

  const { nowEpoch } = nowValues(now);
  const roomIds = rooms.map((room) => room.roomId);
  await repository.cleanupExpiredHolds(roomIds, nights, nowEpoch);

  const reservationsPerRoom = await Promise.all(
    rooms.map((room) => repository.getReservations(room.roomId, nights))
  );

  const roomAvailability = rooms.map((room, index) => {
    const conflicts = reservationsPerRoom[index].filter(
      (res) =>
        (res.status === 'ACTIVE' || (res.status === 'HELD' && res.holdExpiresAtEpoch > nowEpoch)) &&
        (!ignoreBookingId || res.bookingId !== ignoreBookingId)
    );
    return {
      roomId: room.roomId,
      roomName: room.roomName,
      available: conflicts.length === 0,
      unavailableDates: conflicts.map((c) => c.date),
    };
  });

  const { pricing, promo } = calculateBookingPricing({
    rooms,
    nights,
    promoCode: input.promoCode,
  });

  const cancellationPolicy = buildCancellationPolicy({
    checkIn: input.checkIn,
    rooms,
    pricing,
  });

  return {
    available: roomAvailability.every((item) => item.available),
    roomAvailability,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    nights,
    nightCount: nights.length,
    rooms,
    guestCount,
    adults,
    children,
    pricing,
    promo,
    cancellationPolicy,
  };
}

export async function createBooking(
  repository,
  input,
  {
    paymentService = null,
    holdMinutes = environment.booking?.holdMinutes ?? environment.payment?.holdMinutes ?? 15,
    now = Date.now,
  } = {}
) {
  const startedAt = process.hrtime.bigint();
  try {
    const { checkIn, checkOut, userId, userSub, profile, promoCode } = input;
    const nights = getNights(checkIn, checkOut);
    const { rooms, adults, children, guestCount } = await resolveAndValidateRooms(
      repository,
      input,
      nights
    );

    const roomIds = rooms.map((room) => room.roomId);
    let { nowEpoch } = nowValues(now);
    await repository.cleanupExpiredHolds(roomIds, nights, nowEpoch);

    const reservationsPerRoom = await Promise.all(
      rooms.map((room) => repository.getReservations(room.roomId, nights))
    );
    if (
      reservationsPerRoom.some((reservations) =>
        reservations.some(
          (reservation) =>
            reservation.status === 'ACTIVE' ||
            (reservation.status === 'HELD' && reservation.holdExpiresAtEpoch > nowEpoch)
        )
      )
    ) {
      throw new AppError(409, 'One or more selected rooms are no longer available for these dates.', 'ROOM_UNAVAILABLE');
    }

    const { pricing, promo } = calculateBookingPricing({
      rooms,
      nights,
      promoCode,
    });
    const cancellationPolicy = buildCancellationPolicy({ checkIn, rooms, pricing });

    const ownerId = userId || userSub;
    const bookingId = randomUUID();
    const createdAt = new Date(now()).toISOString();
    const nightlyRateSum = rooms.reduce((sum, room) => sum + room.pricePerNight, 0);

    const booking = {
      bookingId,
      paymentAttemptId: randomUUID(),
      userId: ownerId,
      guest: {
        email: profile?.email || '',
        firstName: profile?.firstName || '',
        lastName: profile?.lastName || '',
      },
      roomId: rooms[0].roomId,
      roomName: formatRoomTitle(rooms),
      roomCategory: rooms[0].roomCategory,
      rooms,
      checkIn,
      checkOut,
      nights,
      guestCount,
      adults,
      children,
      pricePerNight: nightlyRateSum,
      totalPrice: pricing.totalAmount,
      currency: pricing.currency,
      paymentAmount: pricing.paymentAmountMinorUnits,
      pricing,
      promo,
      cancellationPolicy,
      paymentStatus: 'CREATED',
      status: 'PENDING_PAYMENT',
      invoiceId: null,
      confirmationEmailStatus: 'PENDING',
      reminderEmailStatus: 'PENDING',
      timeline: [
        createTimelineEvent({
          type: 'BOOKING_CREATED',
          label: 'Reservation hold created',
          description: `Held ${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'} for ${nights.length} ${nights.length === 1 ? 'night' : 'nights'} awaiting payment.`,
          actorType: 'GUEST',
          actorId: ownerId,
          timestamp: createdAt,
        }),
      ],
    };

    if (paymentService) {
      const receipt = `${bookingId.slice(0, 20)}-${randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const order = await paymentService.createOrder({
        amount: booking.paymentAmount,
        currency: booking.currency,
        receipt,
        bookingId,
      });
      booking.razorpayOrderId = order.id;
      booking.razorpayOrderIds = [order.id];
    }

    ({ nowEpoch } = nowValues(now));
    await repository.cleanupExpiredHolds(roomIds, nights, nowEpoch);
    const latestReservations = await Promise.all(
      rooms.map((room) => repository.getReservations(room.roomId, nights))
    );
    if (
      latestReservations.some((reservations) =>
        reservations.some(
          (reservation) =>
            reservation.status === 'ACTIVE' ||
            (reservation.status === 'HELD' && reservation.holdExpiresAtEpoch > nowEpoch)
        )
      )
    ) {
      throw new AppError(409, 'One or more selected rooms are no longer available for these dates.', 'ROOM_UNAVAILABLE');
    }

    booking.holdExpiresAtEpoch = nowEpoch + holdMinutes * 60;
    booking.holdExpiresAt = new Date(booking.holdExpiresAtEpoch * 1000).toISOString();
    booking.createdAt = createdAt;
    booking.updatedAt = createdAt;

    const roomNights = buildRoomNights(rooms, nights);
    const created = await repository.createPendingBooking(booking, roomNights, nowEpoch);
    const normalized = normalizeBookingRecord(created);
    const durationMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
    recordBookingMetric('bookings_created_total', {
      outcome: 'success',
      booking_status: 'PENDING_PAYMENT',
      payment_status: 'CREATED',
      room_category: normalized.roomCategory || 'unknown',
    });
    recordBookingMetric('booking_creation_duration_ms', {
      outcome: 'success',
      room_category: normalized.roomCategory || 'unknown',
    }, durationMs);
    return { booking: normalized, checkout: checkoutDetails(normalized, paymentService, profile) };
  } catch (error) {
    const durationMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
    const failureCode = error?.code || 'BOOKING_REJECTED';
    if (failureCode === 'ROOM_UNAVAILABLE') {
      recordBookingMetric('room_unavailable_total', { operation: 'create_booking' });
    }
    recordBookingMetric('bookings_rejected_total', {
      operation: 'create_booking',
      failure_code: failureCode,
    });
    recordBookingMetric('booking_creation_duration_ms', {
      outcome: 'rejected',
      failure_code: failureCode,
    }, durationMs);
    throw error;
  }
}

export async function retryBookingPayment(
  repository,
  bookingId,
  userId,
  { paymentService = null, now = Date.now } = {}
) {
  let booking = await repository.getBooking(bookingId);
  if (!booking || (booking.userId || booking.userSub) !== userId) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }
  let { nowEpoch } = nowValues(now);
  booking = await releaseExpiredHolds(repository, booking, nowEpoch);
  if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  assertHoldActive(booking, nowEpoch);

  const useRazorpay = Boolean(paymentService || booking.razorpayOrderId);
  if (useRazorpay) {
    const gateway = paymentService || razorpayService;
    if (booking.paymentStatus === 'CREATED' && booking.razorpayOrderId) {
      return { booking, checkout: checkoutDetails(booking, gateway, booking.guest) };
    }
    if (!['FAILED', 'CREATED'].includes(booking.paymentStatus)) {
      throw new AppError(409, 'This booking cannot be retried.', 'INVALID_BOOKING_TRANSITION');
    }
    const receipt = `${bookingId.slice(0, 20)}-${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const order = await gateway.createOrder({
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
    recordPaymentMetric('payment_retry_total', { provider: 'razorpay_test', outcome: 'initiated' });
    return { booking, checkout: checkoutDetails(booking, gateway, booking.guest) };
  }

  if (booking.paymentStatus === 'CREATED' && booking.paymentAttemptId) {
    const normalized = normalizeBookingRecord(booking);
    return { booking: normalized, checkout: checkoutDetails(normalized) };
  }
  if (!['FAILED', 'CREATED'].includes(booking.paymentStatus)) {
    throw new AppError(409, 'This booking cannot be retried.', 'INVALID_BOOKING_TRANSITION');
  }

  const previousAttemptId = booking.paymentAttemptId;
  let nowIso;
  ({ nowEpoch, nowIso } = nowValues(now));
  const timelineEvent = createTimelineEvent({
    type: 'PAYMENT_RETRIED',
    label: 'Demo payment retried',
    description: 'Guest initiated a fresh demo payment attempt.',
    actorType: 'GUEST',
    actorId: userId,
    timestamp: nowIso,
  });

  booking = await repository.updatePaymentAttempt(
    bookingId,
    randomUUID(),
    nowEpoch,
    previousAttemptId,
    { timelineEvent }
  );
  recordPaymentMetric('payment_retry_total', { provider: 'simulation', outcome: 'initiated' });
  const normalized = normalizeBookingRecord(booking);
  return { booking: normalized, checkout: checkoutDetails(normalized) };
}

export async function simulateBookingPayment(
  repository,
  bookingId,
  userId,
  outcome,
  { now = Date.now, emailSender = sendBookingConfirmation } = {}
) {
  const startedAt = process.hrtime.bigint();
  let booking = await repository.getBooking(bookingId);
  if (!booking || (booking.userId || booking.userSub) !== userId) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }
  if (outcome === 'success' && booking.status === 'CONFIRMED' && booking.paymentStatus === 'SIMULATED') {
    return normalizeBookingRecord(booking);
  }

  const { nowEpoch, nowIso } = nowValues(now);
  booking = await releaseExpiredHolds(repository, booking, nowEpoch);
  if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  assertHoldActive(booking, nowEpoch);
  if (booking.paymentStatus !== 'CREATED') {
    throw new AppError(409, 'Retry the demo payment before choosing an outcome.', 'INVALID_BOOKING_TRANSITION');
  }

  recordPaymentMetric('payment_attempts_total', { provider: 'simulation' });

  if (outcome === 'failure') {
    const failedEvent = createTimelineEvent({
      type: 'PAYMENT_FAILED',
      label: 'Demo payment failed',
      description: 'Simulated payment failure recorded; room hold remains active.',
      actorType: 'GUEST',
      actorId: userId,
      timestamp: nowIso,
    });
    const activeRequestId = getRequestId();
    if (activeRequestId) failedEvent.requestId = activeRequestId;
    const failed = await repository.markPaymentFailed(bookingId, {
      attemptId: booking.paymentAttemptId,
      failureCode: 'DEMO_PAYMENT_FAILED',
      nowEpoch,
      timelineEvent: failedEvent,
    });
    const durationMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
    recordPaymentMetric('payment_failure_total', {
      provider: 'simulation',
      outcome: 'failed',
      failure_code: 'DEMO_PAYMENT_FAILED',
      payment_status: 'FAILED',
    });
    recordPaymentMetric('payment_duration_ms', {
      provider: 'simulation',
      outcome: 'failed',
      failure_code: 'DEMO_PAYMENT_FAILED',
    }, durationMs);
    maybeAlertFailedPayments('simulation', 'DEMO_PAYMENT_FAILED');
    logger.warn('payment.simulated_failed', {
      provider: 'simulation',
      isSimulated: true,
      failureCode: 'DEMO_PAYMENT_FAILED',
      durationMs,
    });
    return normalizeBookingRecord(failed);
  }

  const invoiceId = booking.invoiceId || generateInvoiceId(bookingId, booking.createdAt || nowIso);
  const confirmedEvent = createTimelineEvent({
    type: 'BOOKING_CONFIRMED',
    label: 'Booking confirmed (Demo)',
    description: `Simulated payment succeeded. Invoice ${invoiceId} issued.`,
    actorType: 'GUEST',
    actorId: userId,
    timestamp: nowIso,
  });

  let result;
  try {
    result = await repository.confirmPendingBooking(bookingId, {
      attemptId: booking.paymentAttemptId,
      nowEpoch,
      simulatedAt: nowIso,
      invoiceId,
      confirmationEmailStatus: booking.guest?.email ? 'PENDING' : 'SKIPPED',
      timelineEvent: confirmedEvent,
    });
  } catch (error) {
    if (error.code !== 'BOOKING_CONFLICT') throw error;
    const latest = await repository.getBooking(bookingId);
    if (
      latest?.status === 'CONFIRMED' &&
      latest.paymentStatus === 'SIMULATED' &&
      latest.paymentAttemptId === booking.paymentAttemptId
    ) {
      return normalizeBookingRecord(latest);
    }
    throw error;
  }

  const durationMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
  if (result.transitioned) {
    recordPaymentMetric('payment_success_total', {
      provider: 'simulation',
      outcome: 'simulated',
      payment_status: 'SIMULATED',
    });
    recordPaymentMetric('payment_duration_ms', {
      provider: 'simulation',
      outcome: 'simulated',
      payment_status: 'SIMULATED',
    }, durationMs);
    recordBookingMetric('bookings_confirmed_total', {
      outcome: 'simulated',
      booking_status: 'CONFIRMED',
      payment_status: 'SIMULATED',
    });
    recordBookingMetric('booking_confirmation_duration_ms', {
      outcome: 'simulated',
      payment_status: 'SIMULATED',
    }, durationMs);
    logger.info('booking.simulated_payment_confirmed', {
      provider: 'simulation',
      isSimulated: true,
      paymentStatus: 'SIMULATED',
      bookingStatus: 'CONFIRMED',
      durationMs,
    });
  }

  let confirmedBooking = result.booking;
  if (result.transitioned && confirmedBooking.guest?.email) {
    const emailResult = await notifySafely(emailSender, {
      to: confirmedBooking.guest.email,
      firstName: confirmedBooking.guest.firstName,
      booking: normalizeBookingRecord(confirmedBooking),
    });
    const nextTimeline = [
      ...(Array.isArray(confirmedBooking.timeline) ? confirmedBooking.timeline : []),
      createTimelineEvent({
        type: emailResult.status === 'SENT' ? 'CONFIRMATION_EMAIL_SENT' : 'CONFIRMATION_EMAIL_FAILED',
        label: emailResult.status === 'SENT' ? 'Confirmation email sent' : 'Confirmation email failed',
        description:
          emailResult.status === 'SENT'
            ? `Confirmation sent to ${confirmedBooking.guest.email}.`
            : 'Email delivery could not be completed; you can resend from your account.',
        actorType: 'SYSTEM',
        timestamp: new Date(now()).toISOString(),
      }),
    ];
    if (repository.updateBookingFields) {
      confirmedBooking = await repository.updateBookingFields(bookingId, {
        confirmationEmailStatus: emailResult.status,
        timeline: nextTimeline,
      });
    }
  }

  return normalizeBookingRecord(confirmedBooking);
}

export async function verifyBookingPayment(
  repository,
  bookingId,
  userId,
  { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature },
  {
    paymentService = razorpayService,
    emailSender = null,
    now = Date.now,
  } = {}
) {
  const startedAt = process.hrtime.bigint();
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
  recordPaymentMetric('payment_attempts_total', { provider: 'razorpay_test' });
  const payment = await paymentService.fetchPayment(paymentId);
  assertPaymentMatchesBooking(payment, booking, paymentId, orderId);

  const { nowEpoch, nowIso } = nowValues(now);
  if (payment.status !== 'captured' || payment.captured !== true) {
    const failureCode = paymentFailureCode(payment);
    if (payment.status === 'failed' && booking.status === 'PENDING_PAYMENT') {
      await repository.cleanupExpiredHolds(booking.roomId, booking.nights, nowEpoch);
      booking = await repository.getBooking(bookingId);
      if (booking?.status === 'PENDING_PAYMENT' && booking.holdExpiresAtEpoch > nowEpoch) {
        const activeRequestId = getRequestId();
        await repository.markPaymentFailed(bookingId, {
          orderId,
          paymentId,
          failureCode,
          nowEpoch,
          ...(activeRequestId
            ? {
                timelineEvent: createTimelineEvent({
                  type: 'PAYMENT_FAILED',
                  label: 'Payment failed',
                  description: `Payment failed (${failureCode}).`,
                  actorType: 'SYSTEM',
                  timestamp: nowIso,
                }),
              }
            : {}),
        });
      }
    }
    const durationMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
    recordPaymentMetric('payment_failure_total', {
      provider: 'razorpay_test',
      outcome: 'failed',
      failure_code: failureCode,
      payment_status: 'FAILED',
    });
    recordPaymentMetric('payment_duration_ms', {
      provider: 'razorpay_test',
      outcome: 'failed',
      failure_code: failureCode,
    }, durationMs);
    maybeAlertFailedPayments('razorpay_test', failureCode);
    throw new AppError(
      409,
      'Razorpay has not captured this payment. The booking remains unconfirmed.',
      'PAYMENT_NOT_CAPTURED'
    );
  }

  if (booking.status === 'CONFIRMED' && booking.razorpayPaymentId === paymentId) {
    return normalizeBookingRecord(booking);
  }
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

  const invoiceId = booking.invoiceId || generateInvoiceId(bookingId, booking.createdAt || nowIso);
  const confirmedEvent = createTimelineEvent({
    type: 'BOOKING_CONFIRMED',
    label: 'Booking confirmed',
    description: `Razorpay payment ${paymentId} captured. Invoice ${invoiceId} issued.`,
    actorType: 'GUEST',
    actorId: userId,
    timestamp: nowIso,
    metadata: { razorpayPaymentId: paymentId, razorpayTransactionId: paymentId, razorpayOrderId: orderId },
  });

  let result;
  try {
    result = await repository.confirmPendingBooking(bookingId, {
      orderId,
      paymentId,
      nowEpoch,
      capturedAt: nowIso,
      invoiceId,
      confirmationEmailStatus: booking.guest?.email ? 'PENDING' : 'SKIPPED',
      timelineEvent: confirmedEvent,
    });
  } catch (error) {
    if (error.code !== 'BOOKING_CONFLICT') throw error;
    const latest = await repository.getBooking(bookingId);
    if (latest?.status === 'CONFIRMED' && latest.razorpayPaymentId === paymentId) {
      return normalizeBookingRecord(latest);
    }
    throw error;
  }

  const durationMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
  if (result.transitioned) {
    recordPaymentMetric('payment_success_total', {
      provider: 'razorpay_test',
      outcome: 'captured',
      payment_status: 'CAPTURED',
    });
    recordPaymentMetric('payment_duration_ms', {
      provider: 'razorpay_test',
      outcome: 'captured',
      payment_status: 'CAPTURED',
    }, durationMs);
    recordBookingMetric('bookings_confirmed_total', {
      outcome: 'captured',
      booking_status: 'CONFIRMED',
      payment_status: 'CAPTURED',
    });
    recordBookingMetric('booking_confirmation_duration_ms', {
      outcome: 'captured',
      payment_status: 'CAPTURED',
    }, durationMs);
  }

  const normalized = normalizeBookingRecord(result.booking);
  if (result.transitioned) {
    await notifyBooking(repository, 'BOOKING_CONFIRMED', normalized, emailSender);
  }

  return normalized;
}

/**
 * Modifies dates, rooms, guest counts, or promo code on an active PENDING_PAYMENT or CONFIRMED booking.
 */
export async function modifyBooking(
  repository,
  bookingId,
  userId,
  input,
  { now = Date.now, emailSender = null } = {}
) {
  let booking = await repository.getBooking(bookingId);
  if (!booking || (booking.userId || booking.userSub) !== userId) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }

  const { nowEpoch, nowIso } = nowValues(now);
  const todayUtc = getHotelTodayISODate(now());

  if (booking.status === 'PENDING_PAYMENT') {
    booking = await releaseExpiredHolds(repository, booking, nowEpoch);
    if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    assertHoldActive(booking, nowEpoch);
  } else if (booking.status === 'CONFIRMED') {
    if (booking.checkIn <= todayUtc) {
      throw new AppError(
        409,
        'A stay that has already started cannot be modified online.',
        'MODIFICATION_CLOSED'
      );
    }
  } else {
    throw new AppError(409, 'This booking can no longer be modified.', 'INVALID_BOOKING_TRANSITION');
  }

  const nextCheckIn = input.checkIn || booking.checkIn;
  const nextCheckOut = input.checkOut || booking.checkOut;
  const nextNights = getNights(nextCheckIn, nextCheckOut);
  const nextPromoCode =
    input.promoCode !== undefined ? input.promoCode : booking.promo?.code || undefined;

  const existingRooms = getBookingRooms(booking);
  const roomInput = input.rooms?.length
    ? { rooms: input.rooms }
    : input.roomId
      ? { roomId: input.roomId, adults: input.adults, children: input.children, guests: input.guests }
      : {
          rooms: existingRooms.map((r) => ({ roomId: r.roomId, quantity: 1 })),
          adults: input.adults ?? booking.adults ?? booking.guestCount,
          children: input.children ?? booking.children ?? 0,
        };

  const { rooms, adults, children, guestCount } = await resolveAndValidateRooms(
    repository,
    roomInput,
    nextNights
  );

  const newRoomIds = rooms.map((r) => r.roomId);
  await repository.cleanupExpiredHolds(newRoomIds, nextNights, nowEpoch);

  const reservationsPerRoom = await Promise.all(
    rooms.map((room) => repository.getReservations(room.roomId, nextNights))
  );
  const conflict = reservationsPerRoom.some((list) =>
    list.some(
      (res) =>
        res.bookingId !== bookingId &&
        (res.status === 'ACTIVE' || (res.status === 'HELD' && res.holdExpiresAtEpoch > nowEpoch))
    )
  );
  if (conflict) {
    throw new AppError(
      409,
      'One or more selected rooms are unavailable for the updated dates.',
      'ROOM_UNAVAILABLE'
    );
  }

  const { pricing, promo } = calculateBookingPricing({
    rooms,
    nights: nextNights,
    promoCode: nextPromoCode,
  });
  const cancellationPolicy = buildCancellationPolicy({
    checkIn: nextCheckIn,
    rooms,
    pricing,
  });

  const oldRoomNights = getBookingRoomNights(booking);
  const newRoomNights = buildRoomNights(rooms, nextNights);
  const oldSet = new Set(oldRoomNights.map((n) => `${n.roomId}#${n.date}`));
  const newSet = new Set(newRoomNights.map((n) => `${n.roomId}#${n.date}`));

  const nightsToRelease = oldRoomNights.filter((n) => !newSet.has(`${n.roomId}#${n.date}`));
  const nightsToReserve = newRoomNights.filter((n) => !oldSet.has(`${n.roomId}#${n.date}`));

  const nightlyRateSum = rooms.reduce((sum, room) => sum + room.pricePerNight, 0);
  const nextTimeline = [
    ...(Array.isArray(booking.timeline) ? booking.timeline : []),
    createTimelineEvent({
      type: 'BOOKING_MODIFIED',
      label: 'Booking modified',
      description: `Updated stay to ${nextCheckIn} – ${nextCheckOut} (${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'}, ${guestCount} ${guestCount === 1 ? 'guest' : 'guests'}).`,
      actorType: 'GUEST',
      actorId: userId,
      timestamp: nowIso,
    }),
  ];

  const updatedBooking = {
    ...booking,
    roomId: rooms[0].roomId,
    roomName: formatRoomTitle(rooms),
    roomCategory: rooms[0].roomCategory,
    rooms,
    checkIn: nextCheckIn,
    checkOut: nextCheckOut,
    nights: nextNights,
    guestCount,
    adults,
    children,
    pricePerNight: nightlyRateSum,
    totalPrice: pricing.totalAmount,
    currency: pricing.currency,
    paymentAmount: pricing.paymentAmountMinorUnits,
    amountPaidMinorUnits: Number.isSafeInteger(booking.amountPaidMinorUnits)
      ? booking.amountPaidMinorUnits
      : ['CAPTURED', 'SIMULATED'].includes(booking.paymentStatus)
        ? Number(booking.paymentAmount || 0)
        : 0,
    previousTotalAmount: Number(booking.pricing?.totalAmount ?? booking.totalPrice ?? 0),
    modificationNotice: 'Booking details are updated.',
    pricing,
    promo,
    cancellationPolicy,
    timeline: nextTimeline,
    updatedAt: nowIso,
  };

  const updatedTotalMinorUnits = pricing.paymentAmountMinorUnits;
  updatedBooking.amountDueMinorUnits = Math.max(0, updatedTotalMinorUnits - updatedBooking.amountPaidMinorUnits);
  if (updatedBooking.amountDueMinorUnits === 0) {
    // Preserve the provider-specific fully-paid status for compatibility.
    updatedBooking.paymentStatus = booking.paymentStatus === 'SIMULATED' ? 'SIMULATED' : 'CAPTURED';
  } else {
    updatedBooking.paymentStatus = updatedBooking.amountPaidMinorUnits > 0 ? 'PARTIALLY_PAID' : booking.paymentStatus;
  }

  const saved = await repository.modifyBooking(bookingId, {
    expectedUpdatedAt: booking.updatedAt,
    updatedBooking,
    nightsToRelease,
    nightsToReserve,
    nowEpoch,
  });

  const normalized = normalizeBookingRecord(saved);
  if (normalized.status === 'CONFIRMED') {
    await notifyBooking(repository, 'BOOKING_MODIFIED', normalized, emailSender);
  }

  return normalized;
}

/**
 * Generates a structured invoice for a booking.
 */
export async function generateBookingInvoice(
  repository,
  bookingId,
  userId,
  { isAdmin = false } = {}
) {
  const raw = await repository.getBooking(bookingId);
  if (!raw || (!isAdmin && (raw.userId || raw.userSub) !== userId)) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }
  const booking = normalizeBookingRecord(raw);
  const invoiceId = booking.invoiceId || generateInvoiceId(booking.bookingId, booking.createdAt);

  const transactionId =
    booking.razorpayTransactionId || booking.razorpayPaymentId || booking.paymentId || null;

  return {
    invoiceId,
    bookingId: booking.bookingId,
    issuedAt: booking.paymentCapturedAt || booking.simulatedAt || booking.createdAt,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    modificationNotice: booking.modificationNotice || null,
    previousTotalAmount: booking.previousTotalAmount ?? null,
    paymentSummary: {
      totalAmount: booking.pricing?.totalAmount ?? booking.totalPrice ?? 0,
      amountPaid: (booking.amountPaidMinorUnits || 0) / 100,
      amountDue: (booking.amountDueMinorUnits || 0) / 100,
      currency: booking.pricing?.currency || booking.currency || 'INR',
      status: booking.amountDueMinorUnits > 0
        ? (booking.amountPaidMinorUnits > 0 ? 'Partially Paid' : 'Due')
        : 'Paid',
    },
    razorpayTransactionId: transactionId,
    razorpayPaymentId: booking.razorpayPaymentId || null,
    razorpayOrderId: booking.razorpayOrderId || null,
    payment: {
      status: booking.paymentStatus || null,
      transactionId,
      razorpayPaymentId: booking.razorpayPaymentId || null,
      razorpayOrderId: booking.razorpayOrderId || null,
      capturedAt: booking.paymentCapturedAt || booking.simulatedAt || null,
    },
    simulatedPaymentDisclaimer:
      booking.paymentStatus === 'SIMULATED'
        ? 'Simulated demo payment record. No real funds were collected or transferred.'
        : 'Demo reservation summary. No real funds have been collected.',
    hotel: {
      name: 'Hotel Elara',
      address: 'EM-4/1, Sector-V, Salt Lake, Kolkata-700091, West Bengal, India',
      phone: '+91 8697459659',
      email: 'info@hotelelara.xyz',
      website: 'https://hotelelara.xyz',
    },
    guest: {
      name: [booking.guest?.firstName, booking.guest?.lastName].filter(Boolean).join(' ') || 'Elara Guest',
      email: booking.guest?.email || '',
    },
    stay: {
      checkIn: booking.checkIn,
      checkOut: booking.checkOut,
      nights: booking.nights?.length || 0,
      guestCount: booking.guestCount,
      adults: booking.adults,
      children: booking.children,
    },
    rooms: booking.rooms,
    promo: booking.promo,
    pricing: booking.pricing,
    cancellationPolicy: booking.cancellationPolicy,
  };
}

/**
 * Sends (or resends) a booking confirmation email and records status + timeline event.
 */
export async function sendBookingConfirmationEmail(
  repository,
  bookingId,
  userId,
  { isAdmin = false, emailSender = sendBookingConfirmation, now = Date.now } = {}
) {
  const raw = await repository.getBooking(bookingId);
  if (!raw || (!isAdmin && (raw.userId || raw.userSub) !== userId)) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }
  const booking = normalizeBookingRecord(raw);
  if (!booking.guest?.email) {
    throw new AppError(400, 'No email address is attached to this booking.', 'EMAIL_RECIPIENT_REQUIRED');
  }

  await emailSender({
    to: booking.guest.email,
    firstName: booking.guest.firstName,
    booking,
  });

  const nowIso = new Date(now()).toISOString();
  const nextTimeline = [
    ...booking.timeline,
    createTimelineEvent({
      type: 'CONFIRMATION_EMAIL_SENT',
      label: 'Confirmation email sent',
      description: `Confirmation email sent to ${booking.guest.email}.`,
      actorType: isAdmin ? 'ADMIN' : 'GUEST',
      actorId: userId,
      timestamp: nowIso,
    }),
  ];

  const updated = await repository.updateBookingFields(bookingId, {
    confirmationEmailStatus: 'SENT',
    timeline: nextTimeline,
    updatedAt: nowIso,
  });
  return normalizeBookingRecord(updated);
}

/**
 * Sends a pre-arrival reminder email for a confirmed upcoming booking.
 */
export async function sendBookingReminderEmail(
  repository,
  bookingId,
  userId,
  { isAdmin = false, emailSender = sendBookingReminder, now = Date.now } = {}
) {
  const raw = await repository.getBooking(bookingId);
  if (!raw || (!isAdmin && (raw.userId || raw.userSub) !== userId)) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }
  const booking = normalizeBookingRecord(raw);
  if (booking.status !== 'CONFIRMED') {
    throw new AppError(409, 'Reminders can only be sent for confirmed bookings.', 'INVALID_BOOKING_TRANSITION');
  }
  if (!booking.guest?.email) {
    throw new AppError(400, 'No email address is attached to this booking.', 'EMAIL_RECIPIENT_REQUIRED');
  }

  await emailSender({
    to: booking.guest.email,
    firstName: booking.guest.firstName,
    booking,
  });

  const nowIso = new Date(now()).toISOString();
  const nextTimeline = [
    ...booking.timeline,
    createTimelineEvent({
      type: 'REMINDER_EMAIL_SENT',
      label: 'Stay reminder email sent',
      description: `Pre-arrival reminder sent to ${booking.guest.email}.`,
      actorType: isAdmin ? 'ADMIN' : 'GUEST',
      actorId: userId,
      timestamp: nowIso,
    }),
  ];

  const updated = await repository.updateBookingFields(bookingId, {
    reminderEmailStatus: 'SENT',
    timeline: nextTimeline,
    updatedAt: nowIso,
  });
  return normalizeBookingRecord(updated);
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
  { paymentService = razorpayService, emailSender = null, now = Date.now } = {}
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
      const invoiceId = current.invoiceId || generateInvoiceId(current.bookingId, current.createdAt || nowIso);
      const confirmedEvent = createTimelineEvent({
        type: 'BOOKING_CONFIRMED',
        label: 'Booking confirmed',
        description: `Razorpay payment ${entity.id} captured via webhook. Invoice ${invoiceId} issued.`,
        actorType: 'SYSTEM',
        timestamp: nowIso,
        metadata: { razorpayPaymentId: entity.id, razorpayTransactionId: entity.id, razorpayOrderId: entity.order_id },
      });
      const result = await repository.confirmPendingBooking(current.bookingId, {
        orderId: entity.order_id,
        paymentId: entity.id,
        nowEpoch,
        capturedAt: nowIso,
        invoiceId,
        confirmationEmailStatus: current.guest?.email ? 'PENDING' : 'SKIPPED',
        timelineEvent: confirmedEvent,
      });
      processed = true;
      if (result.transitioned) await notifyBooking(repository, 'BOOKING_CONFIRMED', normalizeBookingRecord(result.booking), emailSender);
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
