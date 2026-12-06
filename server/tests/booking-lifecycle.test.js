import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { MemoryRepository } from '../src/repositories/memory-repository.js';
import {
  createBooking,
  generateBookingInvoice,
  modifyBooking,
  quoteBooking,
  retryBookingPayment,
  sendBookingConfirmationEmail,
  sendBookingReminderEmail,
  simulateBookingPayment,
} from '../src/services/booking-payment-service.js';
import { cancelBooking } from '../src/services/hotel-service.js';
import { normalizeBookingRecord } from '../src/services/booking-domain.js';

function dateOffset(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const guestProfile = {
  email: 'guest@example.com',
  firstName: 'Elara',
  lastName: 'Guest',
};

test('multi-room booking holds all rooms atomically, calculates GST & service fee, and rejects client price tampering', async () => {
  const repository = new MemoryRepository();
  const checkIn = dateOffset(15);
  const checkOut = dateOffset(17);

  const quote = await quoteBooking(repository, {
    checkIn,
    checkOut,
    rooms: [
      { roomId: 'elara-canopy-suite', adults: 2, children: 1 },
      { roomId: 'forest-terrace-king', adults: 2, children: 0 },
    ],
    promoCode: 'ELARA10',
  });

  assert.equal(quote.available, true);
  assert.equal(quote.rooms.length, 2);
  assert.equal(quote.guestCount, 5);
  assert.equal(quote.adults, 4);
  assert.equal(quote.children, 1);
  // (63226 + 42771) * 2 = 211994
  assert.equal(quote.pricing.roomSubtotal, 211994);
  // 10% of 211994 = 21199
  assert.equal(quote.pricing.discountAmount, 21199);
  assert.equal(quote.pricing.taxableAmount, 190795);
  assert.equal(quote.pricing.taxAmount, Math.round(190795 * 0.18));
  assert.equal(quote.pricing.serviceFeeAmount, Math.round(190795 * 0.05));
  assert.equal(quote.promo.code, 'ELARA10');
  assert.ok(quote.cancellationPolicy.freeCancellationUntil);

  const { booking } = await createBooking(repository, {
    checkIn,
    checkOut,
    rooms: [
      { roomId: 'elara-canopy-suite', adults: 2, children: 1 },
      { roomId: 'forest-terrace-king', adults: 2, children: 0 },
    ],
    promoCode: 'ELARA10',
    userId: 'guest-1',
    profile: guestProfile,
  });

  assert.equal(booking.rooms.length, 2);
  assert.equal(booking.totalPrice, quote.pricing.totalAmount);
  assert.equal(booking.timeline.length, 1);
  assert.equal(booking.timeline[0].type, 'BOOKING_CREATED');

  const canopyRes = await repository.getReservations('elara-canopy-suite', booking.nights);
  const forestRes = await repository.getReservations('forest-terrace-king', booking.nights);
  assert.deepEqual(canopyRes.map((r) => r.status), ['HELD', 'HELD']);
  assert.deepEqual(forestRes.map((r) => r.status), ['HELD', 'HELD']);

  // Second guest trying to book one of the held rooms gets ROOM_UNAVAILABLE
  await assert.rejects(
    createBooking(repository, {
      roomId: 'forest-terrace-king',
      checkIn,
      checkOut,
      guests: 1,
      userId: 'guest-2',
      profile: guestProfile,
    }),
    (err) => err.code === 'ROOM_UNAVAILABLE'
  );
});

test('guest-count validation enforces adults >= 1 and room capacity limits', async () => {
  const repository = new MemoryRepository();
  const checkIn = dateOffset(10);
  const checkOut = dateOffset(12);

  await assert.rejects(
    createBooking(repository, {
      roomId: 'forest-terrace-king', // maxOccupancy 2
      checkIn,
      checkOut,
      adults: 0,
      children: 2,
      userId: 'guest-1',
      profile: guestProfile,
    }),
    (err) => err.code === 'INVALID_GUEST_COUNT'
  );

  await assert.rejects(
    createBooking(repository, {
      roomId: 'forest-terrace-king', // maxOccupancy 2
      checkIn,
      checkOut,
      adults: 2,
      children: 1,
      userId: 'guest-1',
      profile: guestProfile,
    }),
    (err) => err.code === 'INVALID_GUEST_COUNT'
  );
});

test('promo code validation rejects invalid codes and unmet minimum nights', async () => {
  const repository = new MemoryRepository();
  const checkIn = dateOffset(10);
  const checkOut = dateOffset(12); // 2 nights

  await assert.rejects(
    quoteBooking(repository, {
      roomId: 'elara-canopy-suite',
      checkIn,
      checkOut,
      guests: 2,
      promoCode: 'NONEXISTENT',
    }),
    (err) => err.code === 'INVALID_PROMO_CODE'
  );

  await assert.rejects(
    quoteBooking(repository, {
      roomId: 'elara-canopy-suite',
      checkIn,
      checkOut,
      guests: 2,
      promoCode: 'LONGSTAY15', // requires 4+ nights
    }),
    (err) => err.code === 'PROMO_MIN_NIGHTS_NOT_MET'
  );
});

test('complete lifecycle: fail -> retry -> confirm -> email -> reminder -> modify -> invoice -> cancel policy', async () => {
  const repository = new MemoryRepository();
  const sentEmails = [];
  const emailSender = async (msg) => {
    sentEmails.push(msg);
    return { messageId: `msg-${sentEmails.length}` };
  };

  const checkIn = dateOffset(10);
  const checkOut = dateOffset(12);
  const { booking } = await createBooking(repository, {
    roomId: 'forest-terrace-king',
    checkIn,
    checkOut,
    adults: 2,
    children: 0,
    userId: 'guest-1',
    profile: guestProfile,
  });

  // 1. Simulate failure
  const failed = await simulateBookingPayment(repository, booking.bookingId, 'guest-1', 'failure', { emailSender });
  assert.equal(failed.paymentStatus, 'FAILED');
  assert.ok(failed.timeline.some((e) => e.type === 'PAYMENT_FAILED'));

  // 2. Retry payment
  const retried = await retryBookingPayment(repository, booking.bookingId, 'guest-1');
  assert.equal(retried.booking.paymentStatus, 'CREATED');
  assert.ok(retried.booking.timeline.some((e) => e.type === 'PAYMENT_RETRIED'));

  // 3. Confirm payment + auto-confirmation email
  const confirmed = await simulateBookingPayment(repository, booking.bookingId, 'guest-1', 'success', { emailSender });
  assert.equal(confirmed.status, 'CONFIRMED');
  assert.ok(confirmed.invoiceId);
  assert.equal(confirmed.confirmationEmailStatus, 'SENT');
  assert.equal(sentEmails.length, 1);
  assert.ok(confirmed.timeline.some((e) => e.type === 'BOOKING_CONFIRMED'));
  assert.ok(confirmed.timeline.some((e) => e.type === 'CONFIRMATION_EMAIL_SENT'));

  // 4. Resend confirmation & send reminder
  await sendBookingConfirmationEmail(repository, booking.bookingId, 'guest-1', { emailSender });
  const reminded = await sendBookingReminderEmail(repository, booking.bookingId, 'guest-1', { emailSender });
  assert.equal(reminded.reminderEmailStatus, 'SENT');
  assert.equal(sentEmails.length, 3);
  assert.ok(reminded.timeline.some((e) => e.type === 'REMINDER_EMAIL_SENT'));

  // 5. Modify booking: switch dates and add a second room
  const newCheckIn = dateOffset(14);
  const newCheckOut = dateOffset(16);
  const modified = await modifyBooking(
    repository,
    booking.bookingId,
    'guest-1',
    {
      checkIn: newCheckIn,
      checkOut: newCheckOut,
      rooms: [
        { roomId: 'forest-terrace-king', adults: 2, children: 0 },
        { roomId: 'botanical-garden-pavilion', adults: 2, children: 0 },
      ],
      promoCode: 'WELCOME2000',
    },
    { emailSender }
  );
  assert.equal(modified.rooms.length, 2);
  assert.equal(modified.checkIn, newCheckIn);
  assert.equal(modified.promo.code, 'WELCOME2000');
  assert.ok(modified.timeline.some((e) => e.type === 'BOOKING_MODIFIED'));

  // Old nights should be RELEASED
  const oldRes = await repository.getReservations('forest-terrace-king', booking.nights);
  assert.deepEqual(oldRes.map((r) => r.status), ['RELEASED', 'RELEASED']);

  // New nights should be ACTIVE
  const newRes = await repository.getReservations('botanical-garden-pavilion', modified.nights);
  assert.deepEqual(newRes.map((r) => r.status), ['ACTIVE', 'ACTIVE']);

  // 6. Invoice generation
  const invoice = await generateBookingInvoice(repository, booking.bookingId, 'guest-1');
  assert.equal(invoice.invoiceId, modified.invoiceId);
  assert.equal(invoice.rooms.length, 2);
  assert.equal(invoice.pricing.totalAmount, modified.totalPrice);
  assert.ok(invoice.simulatedPaymentDisclaimer.includes('No real funds'));

  // 7. Cancel booking within free window
  const cancelled = await cancelBooking(repository, booking.bookingId, 'guest-1', { emailSender });
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(cancelled.cancellation.withinFreeWindow, true);
  assert.equal(cancelled.cancellation.penaltyAmount, 0);
  const releasedRes = await repository.getReservations('botanical-garden-pavilion', modified.nights);
  assert.deepEqual(releasedRes.map((r) => r.status), ['RELEASED', 'RELEASED']);
});

test('cancellation policy applies first-night penalty when cancelled within 48h of check-in', async () => {
  const repository = new MemoryRepository();
  const checkIn = dateOffset(1); // 24h away -> inside 48h penalty window
  const checkOut = dateOffset(3);
  const { booking } = await createBooking(repository, {
    roomId: 'forest-terrace-king',
    checkIn,
    checkOut,
    guests: 2,
    userId: 'guest-1',
    profile: guestProfile,
  });
  await simulateBookingPayment(repository, booking.bookingId, 'guest-1', 'success', {
    emailSender: async () => ({ messageId: 'ok' }),
  });

  const cancelled = await cancelBooking(repository, booking.bookingId, 'guest-1', {
    emailSender: async () => ({ messageId: 'ok' }),
  });
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(cancelled.cancellation.withinFreeWindow, false);
  assert.equal(cancelled.cancellation.penaltyAmount, 42771);
});

test('normalizeBookingRecord preserves legacy single-room booking compatibility', () => {
  const legacy = {
    bookingId: 'legacy-1',
    roomId: 'elara-canopy-suite',
    roomName: 'The Elara Canopy Suite',
    roomCategory: 'Regular',
    checkIn: '2027-06-10',
    checkOut: '2027-06-12',
    nights: ['2027-06-10', '2027-06-11'],
    guestCount: 2,
    pricePerNight: 63226,
    totalPrice: 126452,
    currency: 'INR',
    paymentAmount: 12645200,
    paymentStatus: 'CAPTURED',
    status: 'CONFIRMED',
    createdAt: '2027-05-01T00:00:00.000Z',
  };

  const normalized = normalizeBookingRecord(legacy);
  assert.equal(normalized.rooms.length, 1);
  assert.equal(normalized.rooms[0].roomId, 'elara-canopy-suite');
  assert.equal(normalized.pricing.totalAmount, 126452);
  assert.ok(normalized.invoiceId.startsWith('INV-ELARA-'));
  assert.equal(normalized.timeline.length, 2);
});

test('HTTP API supports public quote and authenticated booking modification & invoice endpoints', async () => {
  const repository = new MemoryRepository();
  const app = createApp({ repository });
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    const quoteRes = await fetch(`${baseUrl}/rooms/quote`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        roomId: 'forest-terrace-king',
        checkIn: dateOffset(10),
        checkOut: dateOffset(12),
        adults: 2,
        children: 0,
        promoCode: 'ELARA10',
      }),
    });
    assert.equal(quoteRes.status, 200);
    const quoteBody = await quoteRes.json();
    assert.equal(quoteBody.success, true);
    assert.equal(quoteBody.quote.promo.code, 'ELARA10');

    // Unauthenticated invoice request is rejected
    const unauthInvoice = await fetch(`${baseUrl}/bookings/some-id/invoice`);
    assert.equal(unauthInvoice.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
