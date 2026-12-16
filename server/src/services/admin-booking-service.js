import { AppError } from '../utils/app-error.js';
import { normalizeAdminBookingFilters } from '../utils/admin-booking-query.js';
import { safeUser } from './auth-service.js';
import { recordAuditEvent } from './audit-service.js';
import { sendBookingCancellation, sendBookingStatusUpdate } from './email-service.js';
import { defaultRefundProvider } from './refund-provider.js';
import { errorFields, logger } from '../utils/logger.js';
import { getBookingRoomNights, normalizeBookingRecord } from './booking-domain.js';
import { getHotelTodayISODate } from '../utils/dates.js';

async function notifySafely(sender, message) {
  try {
    return await sender(message);
  } catch (error) {
    logger.warn('admin_booking.email_notification_failed', errorFields(error));
    return null;
  }
}

function bookingEmailPayload(booking) {
  return {
    to: booking.guest?.email,
    firstName: booking.guest?.firstName,
    booking,
  };
}

function presentAdminBookingListItem(booking) {
  return {
    bookingId: booking.bookingId,
    userId: booking.userId || booking.userSub || null,
    guest: {
      firstName: booking.guest?.firstName || '',
      lastName: booking.guest?.lastName || '',
      email: booking.guest?.email || '',
      phoneNumber: booking.guest?.phoneNumber || booking.guest?.phone || '',
    },
    roomId: booking.roomId,
    roomName: booking.roomName,
    roomCategory: booking.roomCategory || '',
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    nights: booking.nights || [],
    nightCount: booking.nights?.length || 0,
    guestCount: booking.guestCount,
    pricePerNight: booking.pricePerNight,
    totalPrice: booking.totalPrice,
    currency: booking.currency || 'INR',
    paymentAmount: booking.paymentAmount,
    paymentStatus: booking.paymentStatus,
    paymentAttemptId: booking.paymentAttemptId || null,
    paymentId: booking.paymentId || booking.razorpayPaymentId || null,
    razorpayTransactionId: booking.razorpayTransactionId || booking.razorpayPaymentId || null,
    razorpayOrderId: booking.razorpayOrderId || null,
    status: booking.status,
    holdExpiresAt: booking.holdExpiresAt || null,
    checkedInAt: booking.checkedInAt || null,
    checkedOutAt: booking.checkedOutAt || null,
    refund: booking.refund || null,
    cancellation: booking.cancellation || null,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
  };
}

export async function listAdminBookingsService(repository, query = {}) {
  const filters = normalizeAdminBookingFilters(query);
  const sortBy = query.sortBy || 'createdAt';
  const sortDirection = query.sortDirection || 'desc';
  const limit = query.limit ?? 25;
  const cursor = query.cursor;

  const result = await repository.listAdminBookings({
    filters,
    sortBy,
    sortDirection,
    limit,
    cursor,
  });

  return {
    bookings: result.bookings.map(presentAdminBookingListItem),
    page: result.page,
    filters,
  };
}

export async function getAdminBookingDetail(repository, bookingId) {
  const booking = await repository.getBooking(bookingId);
  if (!booking) {
    throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  }

  const ownerId = booking.userId || booking.userSub || null;
  const [guestUser, room, auditResult] = await Promise.all([
    ownerId && repository.getUserById ? repository.getUserById(ownerId) : null,
    booking.roomId && repository.getRoom ? repository.getRoom(booking.roomId) : null,
    repository.listAuditLogs
      ? repository.listAuditLogs({ entityType: 'BOOKING', entityId: bookingId, limit: 100 })
      : { logs: [] },
  ]);

  const normalized = normalizeBookingRecord(booking);
  const nightCount = normalized.nights?.length || 0;
  return {
    ...presentAdminBookingListItem(normalized),
    rooms: normalized.rooms,
    adults: normalized.adults,
    children: normalized.children,
    promo: normalized.promo,
    cancellationPolicy: normalized.cancellationPolicy,
    timeline: normalized.timeline,
    invoiceId: normalized.invoiceId,
    confirmationEmailStatus: normalized.confirmationEmailStatus,
    reminderEmailStatus: normalized.reminderEmailStatus,
    guestProfile: safeUser(guestUser),
    roomSummary: room
      ? {
          roomId: room.roomId,
          name: room.name,
          category: room.category,
          status: room.status,
          maxOccupancy: room.maxOccupancy,
          bedType: room.bedType,
        }
      : null,
    pricing: {
      pricePerNight: normalized.pricePerNight,
      nights: nightCount,
      subtotal: normalized.pricing.roomSubtotal,
      roomSubtotal: normalized.pricing.roomSubtotal,
      discountAmount: normalized.pricing.discountAmount,
      taxableAmount: normalized.pricing.taxableAmount,
      taxAmount: normalized.pricing.taxAmount,
      feeAmount: normalized.pricing.serviceFeeAmount,
      serviceFeeAmount: normalized.pricing.serviceFeeAmount,
      totalPrice: normalized.totalPrice,
      totalAmount: normalized.pricing.totalAmount,
      totalAmountPaise: normalized.paymentAmount,
      currency: normalized.currency || 'INR',
      lineItems: normalized.pricing.lineItems,
    },
    payment: {
      status: booking.paymentStatus,
      amountPaise: booking.paymentAmount,
      currency: booking.currency || 'INR',
      attemptId: booking.paymentAttemptId || null,
      paymentId: booking.paymentId || booking.razorpayPaymentId || null,
      transactionId: booking.razorpayTransactionId || booking.razorpayPaymentId || booking.paymentId || null,
      orderId: booking.razorpayOrderId || null,
      failureCode: booking.paymentFailureCode || null,
      holdExpiresAt: booking.holdExpiresAt || null,
      simulatedAt: booking.simulatedAt || null,
      capturedAt: booking.paymentCapturedAt || null,
    },
    operations: {
      checkedInAt: booking.checkedInAt || null,
      checkedInBy: booking.checkedInBy || null,
      checkedOutAt: booking.checkedOutAt || null,
      checkedOutBy: booking.checkedOutBy || null,
      earlyCheckInOverride: booking.earlyCheckInOverride || null,
      earlyCheckOutOverride: booking.earlyCheckOutOverride || null,
    },
    cancellation: booking.cancellation || null,
    refund: booking.refund || null,
    auditTimeline: auditResult?.logs || [],
    notifications: booking.notifications || [],
  };
}

export async function checkInAdminBooking(
  repository,
  bookingId,
  input = {},
  auditContext = {},
  { now = Date.now, emailSender = sendBookingStatusUpdate } = {}
) {
  const booking = await repository.getBooking(bookingId);
  if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  if (booking.status === 'CHECKED_IN') {
    return getAdminBookingDetail(repository, bookingId);
  }
  if (booking.status !== 'CONFIRMED') {
    throw new AppError(409, 'Only confirmed bookings can be checked in.', 'INVALID_BOOKING_TRANSITION');
  }

  const nowMs = now();
  const nowIso = new Date(nowMs).toISOString();
  const todayUtc = getHotelTodayISODate(now());

  if (todayUtc >= booking.checkOut) {
    throw new AppError(
      409,
      'Check-in is not allowed on or after the booking check-out date.',
      'CHECK_IN_NOT_ALLOWED'
    );
  }
  if (todayUtc < booking.checkIn) {
    if (!input.earlyCheckInOverride || !input.overrideReason || input.overrideReason.trim().length < 3) {
      throw new AppError(
        409,
        'Early check-in before the scheduled check-in date requires an explicit override and reason.',
        'CHECK_IN_NOT_ALLOWED'
      );
    }
  }

  const actorUserId = auditContext.actor?.userId || 'ADMIN';
  const patch = {
    checkedInAt: nowIso,
    checkedInBy: actorUserId,
    updatedAt: nowIso,
    ...(input.earlyCheckInOverride
      ? {
          earlyCheckInOverride: {
            reason: input.overrideReason.trim(),
            actorUserId,
            at: nowIso,
          },
        }
      : {}),
  };

  try {
    await repository.transitionBookingStatus(bookingId, {
      expectedStatus: 'CONFIRMED',
      expectedUpdatedAt: booking.updatedAt,
      nextStatus: 'CHECKED_IN',
      patch,
    });
  } catch (error) {
    if (error.code === 'BOOKING_CONFLICT') {
      const latest = await repository.getBooking(bookingId);
      if (latest?.status === 'CHECKED_IN') {
        return getAdminBookingDetail(repository, bookingId);
      }
    }
    throw error;
  }

  await recordAuditEvent(repository, {
    ...auditContext,
    action: input.earlyCheckInOverride ? 'BOOKING_EARLY_CHECK_IN_OVERRIDE' : 'BOOKING_CHECK_IN',
    entityType: 'BOOKING',
    entityId: bookingId,
    beforeSummary: { status: booking.status, checkIn: booking.checkIn },
    afterSummary: { status: 'CHECKED_IN', checkedInAt: nowIso },
    reason: input.overrideReason || input.note || '',
    createdAt: nowIso,
  });

  const updated = await repository.getBooking(bookingId);
  await notifySafely(emailSender, { ...bookingEmailPayload(updated), status: 'CHECKED_IN' });
  return getAdminBookingDetail(repository, bookingId);
}

export async function checkOutAdminBooking(
  repository,
  bookingId,
  input = {},
  auditContext = {},
  { now = Date.now, emailSender = sendBookingStatusUpdate } = {}
) {
  const booking = await repository.getBooking(bookingId);
  if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  if (booking.status === 'CHECKED_OUT' || booking.status === 'COMPLETED') {
    return getAdminBookingDetail(repository, bookingId);
  }
  if (booking.status !== 'CHECKED_IN') {
    throw new AppError(409, 'Only checked-in bookings can be checked out.', 'INVALID_BOOKING_TRANSITION');
  }

  const nowMs = now();
  const nowIso = new Date(nowMs).toISOString();
  const todayUtc = getHotelTodayISODate(now());

  if (booking.checkedInAt && nowIso < booking.checkedInAt) {
    throw new AppError(409, 'Check-out cannot occur before check-in.', 'CHECK_OUT_NOT_ALLOWED');
  }
  if (todayUtc < booking.checkOut) {
    if (!input.earlyCheckOutOverride || !input.overrideReason || input.overrideReason.trim().length < 3) {
      throw new AppError(
        409,
        'Early check-out before the scheduled check-out date requires an explicit override and reason.',
        'CHECK_OUT_NOT_ALLOWED'
      );
    }
  }

  const actorUserId = auditContext.actor?.userId || 'ADMIN';
  const patch = {
    checkedOutAt: nowIso,
    checkedOutBy: actorUserId,
    updatedAt: nowIso,
    ...(input.earlyCheckOutOverride
      ? {
          earlyCheckOutOverride: {
            reason: input.overrideReason.trim(),
            actorUserId,
            at: nowIso,
          },
        }
      : {}),
  };

  try {
    await repository.transitionBookingStatus(bookingId, {
      expectedStatus: 'CHECKED_IN',
      expectedUpdatedAt: booking.updatedAt,
      nextStatus: 'CHECKED_OUT',
      patch,
    });
  } catch (error) {
    if (error.code === 'BOOKING_CONFLICT') {
      const latest = await repository.getBooking(bookingId);
      if (latest?.status === 'CHECKED_OUT' || latest?.status === 'COMPLETED') {
        return getAdminBookingDetail(repository, bookingId);
      }
    }
    throw error;
  }

  await recordAuditEvent(repository, {
    ...auditContext,
    action: input.earlyCheckOutOverride ? 'BOOKING_EARLY_CHECK_OUT_OVERRIDE' : 'BOOKING_CHECK_OUT',
    entityType: 'BOOKING',
    entityId: bookingId,
    beforeSummary: { status: booking.status, checkOut: booking.checkOut },
    afterSummary: { status: 'CHECKED_OUT', checkedOutAt: nowIso },
    reason: input.overrideReason || input.note || '',
    createdAt: nowIso,
  });

  const updated = await repository.getBooking(bookingId);
  await notifySafely(emailSender, { ...bookingEmailPayload(updated), status: 'CHECKED_OUT' });
  return getAdminBookingDetail(repository, bookingId);
}

export async function cancelAdminBookingService(
  repository,
  bookingId,
  input = {},
  auditContext = {},
  { now = Date.now, emailSender = sendBookingCancellation } = {}
) {
  const booking = await repository.getBooking(bookingId);
  if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  if (booking.status === 'CANCELLED') {
    return getAdminBookingDetail(repository, bookingId);
  }
  if (!['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN'].includes(booking.status)) {
    throw new AppError(409, 'This booking cannot be cancelled.', 'INVALID_BOOKING_TRANSITION');
  }
  if (booking.status === 'CHECKED_IN') {
    if (!input.allowCheckedInCancel || !input.reason || input.reason.trim().length < 3) {
      throw new AppError(
        409,
        'Cancelling a checked-in booking requires an explicit override and reason.',
        'CANCELLATION_CLOSED'
      );
    }
  }

  const nowIso = new Date(now()).toISOString();
  const todayUtc = getHotelTodayISODate(now());
  const allNights = getBookingRoomNights(booking);
  const nightsToRelease =
    booking.status === 'CHECKED_IN'
      ? allNights.filter((night) => night.date >= todayUtc)
      : allNights;

  const cancellation = {
    actorUserId: auditContext.actor?.userId || 'ADMIN',
    actorEmail: auditContext.actor?.email || '',
    actorRole: auditContext.actor?.role || 'ADMIN',
    at: nowIso,
    reason: input.reason?.trim() || 'Cancelled by administrator',
    source: 'ADMIN',
  };

  try {
    await repository.cancelAdminBooking(bookingId, {
      expectedStatus: booking.status,
      expectedUpdatedAt: booking.updatedAt,
      nightsToRelease,
      cancellation,
    });
  } catch (error) {
    if (error.code === 'BOOKING_CONFLICT') {
      const latest = await repository.getBooking(bookingId);
      if (latest?.status === 'CANCELLED') {
        return getAdminBookingDetail(repository, bookingId);
      }
    }
    throw error;
  }

  await recordAuditEvent(repository, {
    ...auditContext,
    action: 'BOOKING_CANCEL',
    entityType: 'BOOKING',
    entityId: bookingId,
    beforeSummary: { status: booking.status, nights: booking.nights?.length || 0 },
    afterSummary: { status: 'CANCELLED', releasedNights: nightsToRelease.length },
    reason: cancellation.reason,
    createdAt: nowIso,
  });

  const updated = await repository.getBooking(bookingId);
  await notifySafely(emailSender, bookingEmailPayload(updated));
  return getAdminBookingDetail(repository, bookingId);
}

export async function processBookingRefund(
  repository,
  bookingId,
  input,
  auditContext = {},
  { now = Date.now, refundProvider = defaultRefundProvider } = {}
) {
  const booking = await repository.getBooking(bookingId);
  if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');

  const existingProcessed = (booking.refund?.history || []).find(
    (item) => item.idempotencyKey === input.idempotencyKey && item.status === 'PROCESSED'
  );
  if (existingProcessed) {
    return getAdminBookingDetail(repository, bookingId);
  }

  if (booking.paymentStatus === 'REFUNDED' || booking.status === 'REFUNDED') {
    throw new AppError(409, 'This booking has already been fully refunded.', 'REFUND_ALREADY_PROCESSED');
  }
  if (booking.paymentStatus === 'REFUND_PENDING' || booking.status === 'REFUND_PENDING') {
    throw new AppError(409, 'A refund is already in progress for this booking.', 'REFUND_ALREADY_PROCESSED');
  }
  if (!['SIMULATED', 'CAPTURED', 'PARTIALLY_REFUNDED'].includes(booking.paymentStatus)) {
    throw new AppError(
      409,
      'Refunds are only allowed for bookings with a completed or partially refunded payment.',
      'REFUND_NOT_ALLOWED'
    );
  }
  if (!['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'COMPLETED', 'CANCELLED', 'PARTIALLY_REFUNDED'].includes(booking.status)) {
    throw new AppError(409, 'This booking is not eligible for a refund.', 'REFUND_NOT_ALLOWED');
  }

  const capturedPaise = Number(booking.paymentAmount || 0);
  const alreadyRefundedPaise = Number(booking.refund?.totalRefundedPaise || 0);
  const remainingPaise = capturedPaise - alreadyRefundedPaise;
  if (!Number.isSafeInteger(capturedPaise) || capturedPaise <= 0) {
    throw new AppError(409, 'This booking has no refundable payment amount.', 'REFUND_NOT_ALLOWED');
  }
  if (remainingPaise <= 0) {
    throw new AppError(409, 'The full captured amount has already been refunded.', 'REFUND_ALREADY_PROCESSED');
  }

  const requestedPaise = input.amount !== undefined ? input.amount : remainingPaise;
  if (!Number.isSafeInteger(requestedPaise) || requestedPaise <= 0 || requestedPaise > remainingPaise) {
    throw new AppError(
      400,
      `Refund amount must be between 1 and ${remainingPaise} paise.`,
      'REFUND_AMOUNT_INVALID'
    );
  }

  const nowIso = new Date(now()).toISOString();
  const actorUserId = auditContext.actor?.userId || 'ADMIN';

  const beginResult = await repository.beginRefund(bookingId, {
    expectedUpdatedAt: booking.updatedAt,
    idempotencyKey: input.idempotencyKey,
    amountPaise: requestedPaise,
    reason: input.reason,
    actorUserId,
    requestedAt: nowIso,
  });

  if (beginResult.alreadyProcessed) {
    return getAdminBookingDetail(repository, bookingId);
  }

  try {
    const providerResult = await refundProvider.issueRefund({
      booking,
      amountPaise: requestedPaise,
      reason: input.reason,
      idempotencyKey: input.idempotencyKey,
    });

    const newTotalRefundedPaise = alreadyRefundedPaise + requestedPaise;
    const isFullRefund = newTotalRefundedPaise >= capturedPaise;
    const nextPaymentStatus = isFullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
    const nextStatus =
      booking.status === 'CANCELLED'
        ? 'CANCELLED'
        : isFullRefund
          ? 'REFUNDED'
          : 'PARTIALLY_REFUNDED';
    const processedAt = providerResult.processedAt || new Date(now()).toISOString();

    await repository.completeRefund(bookingId, {
      idempotencyKey: input.idempotencyKey,
      providerRefundId: providerResult.providerRefundId,
      provider: providerResult.provider || 'DEMO_SIMULATION',
      amountPaise: requestedPaise,
      totalRefundedPaise: newTotalRefundedPaise,
      nextStatus,
      nextPaymentStatus,
      reason: input.reason,
      actorUserId,
      processedAt,
    });

    await recordAuditEvent(repository, {
      ...auditContext,
      action: isFullRefund ? 'BOOKING_REFUND_FULL' : 'BOOKING_REFUND_PARTIAL',
      entityType: 'BOOKING',
      entityId: bookingId,
      beforeSummary: {
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        totalRefundedPaise: alreadyRefundedPaise,
      },
      afterSummary: {
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
        refundedPaise: requestedPaise,
        totalRefundedPaise: newTotalRefundedPaise,
        providerRefundId: providerResult.providerRefundId,
      },
      reason: input.reason,
      createdAt: processedAt,
    });

    return getAdminBookingDetail(repository, bookingId);
  } catch (error) {
    const failedAt = new Date(now()).toISOString();
    await repository.failRefund(bookingId, {
      idempotencyKey: input.idempotencyKey,
      failureCode: error.code || 'REFUND_PROVIDER_FAILED',
      failureMessage: error.message || 'Refund provider failed.',
      restoreStatus: booking.status,
      restorePaymentStatus: booking.paymentStatus,
      failedAt,
    });
    await recordAuditEvent(repository, {
      ...auditContext,
      action: 'BOOKING_REFUND_FAILED',
      entityType: 'BOOKING',
      entityId: bookingId,
      beforeSummary: { status: booking.status, paymentStatus: booking.paymentStatus },
      afterSummary: { status: booking.status, paymentStatus: booking.paymentStatus, errorCode: error.code || 'REFUND_PROVIDER_FAILED' },
      reason: input.reason,
      createdAt: failedAt,
    });
    if (error instanceof AppError) throw error;
    throw new AppError(502, 'The payment provider could not process the refund.', 'REFUND_PROVIDER_FAILED');
  }
}
