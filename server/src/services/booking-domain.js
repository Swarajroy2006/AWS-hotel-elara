import { randomUUID } from 'node:crypto';
import { AppError } from '../utils/app-error.js';
import { formatCurrency } from '../utils/currency.js';
import { HOTEL_TIME_ZONE, getHotelTodayISODate } from '../utils/dates.js';

export const SERVICE_FEE_RATE = 0.05;
export const GST_STANDARD_RATE = 0.12;
export const GST_LUXURY_RATE = 0.18;
export const GST_LUXURY_THRESHOLD_INR = 7500;
export const FREE_CANCELLATION_HOURS = 48;

function formatHotelDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const datePart = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: HOTEL_TIME_ZONE,
  }).format(date);
  const timePart = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: HOTEL_TIME_ZONE,
  }).format(date);
  return `${datePart} ${timePart} IST`;
}

export const PROMO_CODES = Object.freeze({
  ELARA10: {
    code: 'ELARA10',
    type: 'PERCENT',
    value: 10,
    minNights: 1,
    minSubtotal: 0,
    maxDiscount: 25000,
    description: '10% off room tariff (up to ₹25,000)',
  },
  WELCOME2000: {
    code: 'WELCOME2000',
    type: 'FIXED',
    value: 2000,
    minNights: 1,
    minSubtotal: 15000,
    maxDiscount: 2000,
    description: '₹2,000 off stays of ₹15,000 or more',
  },
  LONGSTAY15: {
    code: 'LONGSTAY15',
    type: 'PERCENT',
    value: 15,
    minNights: 4,
    minSubtotal: 0,
    maxDiscount: 50000,
    description: '15% off stays of 4 nights or more',
  },
  SUITE5000: {
    code: 'SUITE5000',
    type: 'FIXED',
    value: 5000,
    minNights: 2,
    minSubtotal: 40000,
    maxDiscount: 5000,
    description: '₹5,000 off suite bookings of 2+ nights over ₹40,000',
  },
});

/**
 * Evaluates a promo code strictly on the server against the room subtotal and night count.
 * Returns null if no promo code was supplied.
 */
export function evaluatePromoCode(rawCode, { roomSubtotal, nightCount }) {
  if (rawCode === undefined || rawCode === null || String(rawCode).trim() === '') {
    return null;
  }
  const normalizedCode = String(rawCode).trim().toUpperCase();
  const promo = PROMO_CODES[normalizedCode];
  if (!promo) {
    throw new AppError(400, `Promo code "${normalizedCode}" is not valid.`, 'INVALID_PROMO_CODE');
  }
  if (nightCount < promo.minNights) {
    throw new AppError(
      400,
      `Promo code ${promo.code} requires a stay of at least ${promo.minNights} nights.`,
      'PROMO_MIN_NIGHTS_NOT_MET'
    );
  }
  if (roomSubtotal < promo.minSubtotal) {
    throw new AppError(
      400,
      `Promo code ${promo.code} requires a room subtotal of at least ${formatCurrency(promo.minSubtotal, 'INR')}.`,
      'PROMO_MIN_SUBTOTAL_NOT_MET'
    );
  }

  let discountAmount =
    promo.type === 'PERCENT'
      ? Math.round((roomSubtotal * promo.value) / 100)
      : promo.value;

  if (promo.maxDiscount) {
    discountAmount = Math.min(discountAmount, promo.maxDiscount);
  }
  discountAmount = Math.max(0, Math.min(discountAmount, roomSubtotal));

  return {
    code: promo.code,
    type: promo.type,
    value: promo.value,
    discountAmount,
    description: promo.description,
  };
}

/**
 * Computes server-side pricing, taxes (Indian GST), and hospitality service fees.
 */
export function calculateBookingPricing({ rooms, nights, promoCode }) {
  const nightCount = nights.length;
  if (nightCount < 1) {
    throw new AppError(400, 'At least one night is required for pricing.', 'INVALID_DATES');
  }

  const roomSubtotal = rooms.reduce((sum, room) => sum + room.roomSubtotal, 0);
  const promo = evaluatePromoCode(promoCode, { roomSubtotal, nightCount });
  const discountAmount = promo ? promo.discountAmount : 0;
  const taxableAmount = Math.max(0, roomSubtotal - discountAmount);

  const avgNightlyAfterDiscount = taxableAmount / (nightCount * Math.max(1, rooms.length));
  const gstRate = avgNightlyAfterDiscount > GST_LUXURY_THRESHOLD_INR ? GST_LUXURY_RATE : GST_STANDARD_RATE;
  const taxAmount = Math.round(taxableAmount * gstRate);
  const serviceFeeAmount = Math.round(taxableAmount * SERVICE_FEE_RATE);
  const totalAmount = taxableAmount + taxAmount + serviceFeeAmount;
  const paymentAmountMinorUnits = Math.round(totalAmount * 100);

  if (!Number.isSafeInteger(paymentAmountMinorUnits) || paymentAmountMinorUnits < 1) {
    throw new AppError(400, 'The booking total cannot be processed.', 'INVALID_PAYMENT_AMOUNT');
  }

  const lineItems = [
    ...rooms.map((room) => ({
      code: `ROOM_${room.roomId}`,
      label: `${room.roomName} (${nightCount} ${nightCount === 1 ? 'night' : 'nights'})`,
      amount: room.roomSubtotal,
      type: 'ROOM_CHARGE',
    })),
    ...(promo
      ? [
          {
            code: `PROMO_${promo.code}`,
            label: `Promo ${promo.code} (${promo.description})`,
            amount: -discountAmount,
            type: 'PROMO_DISCOUNT',
          },
        ]
      : []),
    {
      code: 'TAX_GST',
      label: `GST (${Math.round(gstRate * 100)}%)`,
      amount: taxAmount,
      type: 'TAX',
    },
    {
      code: 'SERVICE_FEE',
      label: `Service & hospitality fee (${Math.round(SERVICE_FEE_RATE * 100)}%)`,
      amount: serviceFeeAmount,
      type: 'FEE',
    },
  ];

  return {
    pricing: {
      currency: 'INR',
      roomSubtotal,
      discountAmount,
      taxableAmount,
      taxRate: gstRate,
      taxAmount,
      serviceFeeRate: SERVICE_FEE_RATE,
      serviceFeeAmount,
      totalAmount,
      paymentAmountMinorUnits,
      lineItems,
    },
    promo,
  };
}

/**
 * Builds the server-enforced cancellation policy snapshot for a stay.
 */
export function buildCancellationPolicy({ checkIn, rooms, pricing }) {
  const checkInMs = new Date(`${checkIn}T00:00:00.000+05:30`).getTime();
  const freeUntilMs = checkInMs - FREE_CANCELLATION_HOURS * 3600 * 1000;
  const freeCancellationUntil = new Date(freeUntilMs).toISOString();
  const firstNightAmount = Math.min(
    pricing.totalAmount,
    rooms.reduce((sum, room) => sum + room.nightlySubtotal, 0)
  );

  return {
    timezone: HOTEL_TIME_ZONE,
    freeCancellationUntil,
    penaltyType: 'FIRST_NIGHT',
    penaltyValue: firstNightAmount,
    summary: `Free cancellation until ${formatHotelDateTime(freeCancellationUntil)} (${FREE_CANCELLATION_HOURS}h before check-in). Afterwards, a 1-night fee (${formatCurrency(firstNightAmount, 'INR')}) applies. No online cancellation on or after check-in.`,
  };
}

/**
 * Evaluates cancellation eligibility and penalty for a booking at the given timestamp.
 */
export function evaluateCancellation(booking, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString();
  const todayHotel = getHotelTodayISODate(nowMs);

  if (booking.status === 'CONFIRMED' && booking.checkIn <= todayHotel) {
    throw new AppError(409, 'A stay that has started cannot be cancelled online.', 'CANCELLATION_CLOSED');
  }

  if (booking.status === 'PENDING_PAYMENT') {
    return {
      withinFreeWindow: true,
      penaltyAmount: 0,
      refundEligibleAmount: 0,
      policySummary: booking.cancellationPolicy?.summary || 'Pending hold cancelled without charge.',
      cancelledAt: nowIso,
    };
  }

  const totalAmount = booking.pricing?.totalAmount ?? booking.totalPrice ?? 0;
  const freeUntil = booking.cancellationPolicy?.freeCancellationUntil;
  const withinFreeWindow = !freeUntil || nowIso <= freeUntil;
  const penaltyAmount = withinFreeWindow
    ? 0
    : Math.min(totalAmount, booking.cancellationPolicy?.penaltyValue ?? booking.pricePerNight ?? 0);
  const refundEligibleAmount = Math.max(0, totalAmount - penaltyAmount);

  return {
    withinFreeWindow,
    penaltyAmount,
    refundEligibleAmount,
    policySummary:
      booking.cancellationPolicy?.summary ||
      (withinFreeWindow ? 'Cancelled within free cancellation window.' : 'Cancelled after free cancellation window.'),
    cancelledAt: nowIso,
  };
}

/**
 * Creates a structured booking timeline event.
 */
export function createTimelineEvent({
  type,
  label,
  description = '',
  actorType = 'SYSTEM',
  actorId = null,
  timestamp = new Date().toISOString(),
  metadata = null,
}) {
  return {
    eventId: randomUUID(),
    type,
    label,
    description,
    actorType,
    actorId,
    timestamp,
    ...(metadata ? { metadata } : {}),
  };
}

/**
 * Generates a deterministic, human-readable invoice ID for a booking.
 */
export function generateInvoiceId(bookingId, createdAt = new Date().toISOString()) {
  const ym = String(createdAt).slice(0, 7).replace('-', '');
  const shortId = String(bookingId || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();
  return `INV-ELARA-${ym}-${shortId}`;
}

/**
 * Returns the normalized rooms array for both legacy single-room and multi-room bookings.
 */
export function getBookingRooms(booking) {
  if (!booking) return [];
  if (Array.isArray(booking.rooms) && booking.rooms.length > 0) {
    return booking.rooms;
  }
  const nightCount = booking.nights?.length || 1;
  const pricePerNight = Number(booking.pricePerNight || 0);
  const guestCount = Number(booking.guestCount || 1);
  return [
    {
      roomId: booking.roomId,
      roomName: booking.roomName || booking.roomId,
      roomCategory: booking.roomCategory || '',
      quantity: 1,
      guestCount,
      adults: booking.adults ?? guestCount,
      children: booking.children ?? 0,
      pricePerNight,
      nightlySubtotal: pricePerNight,
      roomSubtotal: pricePerNight * nightCount,
      currency: booking.currency || 'INR',
    },
  ];
}

/**
 * Returns all { roomId, date } pairs reserved by a booking.
 */
export function getBookingRoomNights(booking) {
  if (!booking) return [];
  const nights = Array.isArray(booking.nights) ? booking.nights : [];
  const rooms = getBookingRooms(booking);
  const pairs = [];
  for (const room of rooms) {
    if (!room.roomId) continue;
    for (const date of nights) {
      pairs.push({ roomId: room.roomId, date });
    }
  }
  return pairs;
}

/**
 * Normalizes a booking record (including legacy bookings) so consumers always see
 * consistent fields without mutating stored legacy records.
 */
export function normalizeBookingRecord(booking) {
  if (!booking) return null;
  const rooms = getBookingRooms(booking);
  const nightCount = booking.nights?.length || 0;
  const guestCount = Number(booking.guestCount || rooms.reduce((sum, r) => sum + (r.guestCount || 0), 0) || 1);
  const adults = booking.adults ?? guestCount;
  const children = booking.children ?? 0;

  const fallbackSubtotal = rooms.reduce((sum, r) => sum + (r.roomSubtotal || 0), 0) || Number(booking.totalPrice || 0);
  const totalAmount = booking.pricing?.totalAmount ?? Number(booking.totalPrice ?? fallbackSubtotal);
  const currency = booking.pricing?.currency || booking.currency || 'INR';

  const pricing = booking.pricing || {
    currency,
    roomSubtotal: fallbackSubtotal,
    discountAmount: 0,
    taxableAmount: fallbackSubtotal,
    taxRate: 0,
    taxAmount: 0,
    serviceFeeRate: 0,
    serviceFeeAmount: 0,
    totalAmount,
    paymentAmountMinorUnits: booking.paymentAmount ?? Math.round(totalAmount * 100),
    lineItems: [
      {
        code: 'ROOM_LEGACY',
        label: `${booking.roomName || 'Room'} (${nightCount} ${nightCount === 1 ? 'night' : 'nights'})`,
        amount: totalAmount,
        type: 'ROOM_CHARGE',
      },
    ],
  };

  // paymentAmount is the current invoice total (in paise), not the amount
  // collected. Keep the collected amount separate so a later modification
  // cannot make the original payment appear to cover the new total.
  const amountPaidMinorUnits = Number.isSafeInteger(booking.amountPaidMinorUnits)
    ? booking.amountPaidMinorUnits
    : ['CAPTURED', 'SIMULATED'].includes(booking.paymentStatus)
      ? Number(booking.paymentAmount || 0)
      : 0;
  const totalAmountMinorUnits = Math.round(Number(totalAmount) * 100);
  const amountDueMinorUnits = Math.max(0, totalAmountMinorUnits - amountPaidMinorUnits);
  const derivedPaymentStatus = amountDueMinorUnits === 0
    ? (booking.paymentStatus === 'SIMULATED' ? 'SIMULATED' : 'CAPTURED')
    : amountPaidMinorUnits > 0 ? 'PARTIALLY_PAID' : booking.paymentStatus;

  const timeline = Array.isArray(booking.timeline) && booking.timeline.length > 0
    ? booking.timeline
    : [
        {
          eventId: `legacy-created-${booking.bookingId}`,
          type: 'BOOKING_CREATED',
          label: 'Booking created',
          description: `Reservation created for ${booking.roomName || rooms[0]?.roomName || 'room'}.`,
          actorType: 'GUEST',
          actorId: booking.userId || booking.userSub || null,
          timestamp: booking.createdAt || new Date().toISOString(),
        },
        ...(booking.status === 'CONFIRMED'
          ? [
              {
                eventId: `legacy-confirmed-${booking.bookingId}`,
                type: 'BOOKING_CONFIRMED',
                label: 'Booking confirmed',
                description: 'Reservation confirmed.',
                actorType: 'GUEST',
                actorId: booking.userId || booking.userSub || null,
                timestamp: booking.simulatedAt || booking.updatedAt || booking.createdAt,
              },
            ]
          : []),
      ];

  return {
    ...booking,
    amountPaidMinorUnits,
    amountDueMinorUnits,
    paymentStatus: derivedPaymentStatus,
    rooms,
    guestCount,
    adults,
    children,
    pricing,
    promo: booking.promo || null,
    cancellationPolicy: booking.cancellationPolicy || null,
    timeline,
    invoiceId:
      booking.invoiceId ||
      (['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'COMPLETED'].includes(booking.status)
        ? generateInvoiceId(booking.bookingId, booking.createdAt)
        : null),
    razorpayPaymentId: booking.razorpayPaymentId || null,
    razorpayOrderId: booking.razorpayOrderId || null,
    razorpayTransactionId: booking.razorpayTransactionId || booking.razorpayPaymentId || null,
    confirmationEmailStatus: booking.confirmationEmailStatus || 'PENDING',
    reminderEmailStatus: booking.reminderEmailStatus || 'PENDING',
  };
}
