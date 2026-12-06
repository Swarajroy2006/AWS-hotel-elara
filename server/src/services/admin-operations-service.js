function countRetries(booking) {
  if (Array.isArray(booking.paymentAttemptIds) && booking.paymentAttemptIds.length > 1) {
    return booking.paymentAttemptIds.length - 1;
  }
  if (Array.isArray(booking.razorpayOrderIds) && booking.razorpayOrderIds.length > 1) {
    return booking.razorpayOrderIds.length - 1;
  }
  if (Array.isArray(booking.timeline)) {
    return booking.timeline.filter((event) => event?.type === 'PAYMENT_RETRIED').length;
  }
  return 0;
}

function failedRequestId(booking) {
  if (booking.failureRequestId) return booking.failureRequestId;
  if (Array.isArray(booking.timeline)) {
    for (let i = booking.timeline.length - 1; i >= 0; i -= 1) {
      const event = booking.timeline[i];
      if (event?.type === 'PAYMENT_FAILED' && event.requestId) {
        return event.requestId;
      }
    }
  }
  return null;
}

function toSafeFailedPayment(booking) {
  const isRazorpay = Boolean(booking.razorpayOrderId || booking.razorpayPaymentId);
  return {
    bookingId: booking.bookingId,
    bookingReference: String(booking.bookingId || '').slice(0, 8).toUpperCase(),
    amount: booking.totalPrice ?? booking.pricing?.totalAmount ?? null,
    paymentAmountMinorUnits: booking.paymentAmount ?? null,
    currency: booking.currency || 'INR',
    createdAt: booking.createdAt || null,
    updatedAt: booking.updatedAt || null,
    holdExpiresAt: booking.holdExpiresAt || null,
    paymentStatus: booking.paymentStatus || 'UNKNOWN',
    bookingStatus: booking.status || 'UNKNOWN',
    failureCode: booking.paymentFailureCode || (booking.paymentStatus === 'EXPIRED' ? 'PAYMENT_HOLD_EXPIRED' : 'PAYMENT_FAILED'),
    retryCount: countRetries(booking),
    requestId: failedRequestId(booking),
    isSimulated: !isRazorpay,
    paymentMode: isRazorpay ? 'RAZORPAY_TEST' : 'SIMULATED',
  };
}

export async function listFailedPayments(
  repository,
  {
    from = '',
    to = '',
    paymentStatus = '',
    failureCode = '',
    bookingStatus = '',
    limit = 25,
    offset = 0,
  } = {}
) {
  let bookings = [];
  if (typeof repository.listAdminBookings === 'function') {
    const result = await repository.listAdminBookings({ limit: 500 });
    bookings = result?.items || [];
  } else if (typeof repository.listBookings === 'function') {
    bookings = await repository.listBookings();
  }

  let items = bookings.filter(
    (booking) =>
      booking.paymentStatus === 'FAILED' ||
      Boolean(booking.paymentFailureCode) ||
      (paymentStatus === 'EXPIRED' && booking.paymentStatus === 'EXPIRED')
  );

  if (from) {
    const fromMs = Date.parse(from);
    if (Number.isFinite(fromMs)) {
      items = items.filter((b) => Date.parse(b.updatedAt || b.createdAt || '') >= fromMs);
    }
  }
  if (to) {
    const toMs = Date.parse(to);
    if (Number.isFinite(toMs)) {
      items = items.filter((b) => Date.parse(b.updatedAt || b.createdAt || '') <= toMs);
    }
  }
  if (paymentStatus) {
    const target = String(paymentStatus).trim().toUpperCase();
    items = items.filter((b) => String(b.paymentStatus || '').toUpperCase() === target);
  }
  if (failureCode) {
    const target = String(failureCode).trim().toUpperCase();
    items = items.filter((b) =>
      String(b.paymentFailureCode || (b.paymentStatus === 'EXPIRED' ? 'PAYMENT_HOLD_EXPIRED' : 'PAYMENT_FAILED'))
        .toUpperCase()
        .includes(target)
    );
  }
  if (bookingStatus) {
    const target = String(bookingStatus).trim().toUpperCase();
    items = items.filter((b) => String(b.status || '').toUpperCase() === target);
  }

  items.sort(
    (a, b) => Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0)
  );

  const safeLimit = Math.min(Math.max(1, Number(limit) || 25), 100);
  const safeOffset = Math.max(0, Number(offset) || 0);
  const total = items.length;
  const paged = items.slice(safeOffset, safeOffset + safeLimit).map(toSafeFailedPayment);

  return {
    total,
    limit: safeLimit,
    offset: safeOffset,
    items: paged,
  };
}
