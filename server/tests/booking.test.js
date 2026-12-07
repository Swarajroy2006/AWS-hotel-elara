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
  generateBookingInvoice,
  retryBookingPayment,
  verifyBookingPayment,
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

function createTestPaymentService() {
  let orderNumber = 0;
  const payments = new Map();
  const orders = [];
  return {
    orders,
    payments,
    getCheckoutKeyId: () => 'rzp_test_public_key',
    async createOrder(input) {
      orderNumber += 1;
      const order = {
        id: `order_test_${orderNumber}`,
        amount: input.amount,
        currency: input.currency,
        status: 'created',
      };
      orders.push({ ...input, order });
      return order;
    },
    verifyCheckoutSignature(orderId, paymentId, signature) {
      return signature === `signed:${orderId}:${paymentId}`;
    },
    async fetchPayment(paymentId) {
      const payment = payments.get(paymentId);
      if (!payment) throw new Error('Payment not found.');
      return payment;
    },
  };
}

async function startBooking(repository, input = request(), options = {}) {
  const paymentService = options.paymentService || createTestPaymentService();
  const result = await createBooking(repository, input, { ...options, paymentService });
  return { ...result, paymentService };
}

function paymentCallback(booking, paymentId, status = 'captured') {
  return {
    razorpay_order_id: booking.razorpayOrderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: `signed:${booking.razorpayOrderId}:${paymentId}`,
    status,
  };
}

function addPayment(paymentService, booking, paymentId, status = 'captured') {
  paymentService.payments.set(paymentId, {
    id: paymentId,
    order_id: booking.razorpayOrderId,
    amount: booking.paymentAmount,
    currency: booking.currency,
    status,
    captured: status === 'captured',
    ...(status === 'failed' ? { error_code: 'CARD_DECLINED' } : {}),
  });
}

async function captureBooking(repository, booking, paymentService, options = {}) {
  const paymentId = options.paymentId || 'pay_test_1';
  addPayment(paymentService, booking, paymentId, 'captured');
  return verifyBookingPayment(
    repository,
    booking.bookingId,
    'guest-sub-1',
    paymentCallback(booking, paymentId),
    { paymentService, ...options }
  );
}

test('checkout snapshots the server rate and creates a pending booking with a paise order', async () => {
  const repository = new MemoryRepository();
  const { booking, checkout, paymentService } = await startBooking(repository);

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
  assert.equal(checkout.amount, booking.paymentAmount);
  assert.equal(checkout.currency, 'INR');
  assert.equal(checkout.keyId, 'rzp_test_public_key');
  assert.equal('key_secret' in checkout, false);
  assert.equal(paymentService.orders[0].amount, booking.paymentAmount);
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

test('order or persistence failures leave no booking or room hold', async () => {
  const repository = new MemoryRepository();
  const failingGateway = createTestPaymentService();
  failingGateway.createOrder = async () => {
    throw new Error('Provider unavailable');
  };
  await assert.rejects(createBooking(repository, request(), { paymentService: failingGateway }));
  assert.equal((await repository.listBookings({ userId: 'guest-sub-1' })).length, 0);

  const paymentService = createTestPaymentService();
  repository.createPendingBooking = async () => {
    throw new Error('Persistence unavailable');
  };
  await assert.rejects(createBooking(repository, request(), { paymentService }));
  assert.equal((await repository.getReservations('elara-canopy-suite', [
    ...getNights(request().checkIn, request().checkOut),
  ])).length, 0);
});

test('concurrent attempts cannot hold the same room nights', async () => {
  const repository = new MemoryRepository();
  const paymentService = createTestPaymentService();
  const results = await Promise.allSettled([
    createBooking(repository, request(), { paymentService }),
    createBooking(repository, request(), { paymentService }),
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

test('payment verification confirms only a server-fetched captured payment and is idempotent', async () => {
  const repository = new MemoryRepository();
  const { booking, paymentService } = await startBooking(repository);
  addPayment(paymentService, booking, 'pay_authorized', 'authorized');
  await assert.rejects(
    verifyBookingPayment(
      repository,
      booking.bookingId,
      'guest-sub-1',
      paymentCallback(booking, 'pay_authorized'),
      { paymentService }
    ),
    (error) => error.code === 'PAYMENT_NOT_CAPTURED'
  );
  assert.equal((await repository.getBooking(booking.bookingId)).status, 'PENDING_PAYMENT');

  const confirmations = [];
  const emailSender = async (message) => confirmations.push(message);
  const confirmed = await captureBooking(repository, booking, paymentService, { emailSender });
  const repeated = await captureBooking(repository, booking, paymentService, { emailSender });

  assert.equal(confirmed.status, 'CONFIRMED');
  assert.equal(confirmed.paymentStatus, 'CAPTURED');
  assert.equal(confirmed.razorpayTransactionId, 'pay_test_1');
  assert.equal(repeated.razorpayPaymentId, 'pay_test_1');
  assert.equal((await repository.getBooking(booking.bookingId)).razorpayTransactionId, 'pay_test_1');
  const invoice = await generateBookingInvoice(repository, booking.bookingId, 'guest-sub-1');
  assert.equal(invoice.payment.transactionId, 'pay_test_1');
  assert.equal(confirmations.length, 1);
  assert.deepEqual(
    (await repository.getReservations(booking.roomId, booking.nights)).map((item) => item.status),
    ['ACTIVE', 'ACTIVE']
  );
});

test('payment verification rejects an invalid signature and mismatched order', async () => {
  const repository = new MemoryRepository();
  const { booking, paymentService } = await startBooking(repository);
  addPayment(paymentService, booking, 'pay_test_1');

  await assert.rejects(
    verifyBookingPayment(repository, booking.bookingId, 'guest-sub-1', {
      ...paymentCallback(booking, 'pay_test_1'),
      razorpay_signature: 'forged',
    }, { paymentService }),
    (error) => error.code === 'INVALID_PAYMENT_SIGNATURE'
  );
  await assert.rejects(
    verifyBookingPayment(repository, booking.bookingId, 'guest-sub-1', {
      ...paymentCallback(booking, 'pay_test_1'),
      razorpay_order_id: 'order_other',
    }, { paymentService }),
    (error) => error.code === 'PAYMENT_MISMATCH'
  );
});

test('payment verification rejects another guest and mismatched provider payment details', async () => {
  const repository = new MemoryRepository();
  const { booking, paymentService } = await startBooking(repository);
  addPayment(paymentService, booking, 'pay_test_1');
  const callback = paymentCallback(booking, 'pay_test_1');

  await assert.rejects(
    verifyBookingPayment(repository, booking.bookingId, 'different-guest', callback, { paymentService }),
    (error) => error.status === 404 && error.code === 'BOOKING_NOT_FOUND'
  );

  const payment = paymentService.payments.get('pay_test_1');
  payment.amount += 100;
  await assert.rejects(
    verifyBookingPayment(repository, booking.bookingId, 'guest-sub-1', callback, { paymentService }),
    (error) => error.code === 'PAYMENT_MISMATCH'
  );

  payment.amount = booking.paymentAmount;
  paymentService.payments.set('pay_test_2', { ...payment, id: 'pay_test_3' });
  await assert.rejects(
    verifyBookingPayment(
      repository,
      booking.bookingId,
      'guest-sub-1',
      paymentCallback(booking, 'pay_test_2'),
      { paymentService }
    ),
    (error) => error.code === 'PAYMENT_MISMATCH'
  );
});

test('failed payments can be retried with a new current order while old orders are rejected', async () => {
  const repository = new MemoryRepository();
  const { booking, paymentService } = await startBooking(repository);
  addPayment(paymentService, booking, 'pay_failed', 'failed');

  await assert.rejects(
    verifyBookingPayment(
      repository,
      booking.bookingId,
      'guest-sub-1',
      paymentCallback(booking, 'pay_failed'),
      { paymentService }
    ),
    (error) => error.code === 'PAYMENT_NOT_CAPTURED'
  );
  assert.equal((await repository.getBooking(booking.bookingId)).paymentStatus, 'FAILED');

  const retried = await retryBookingPayment(repository, booking.bookingId, 'guest-sub-1', { paymentService });
  assert.notEqual(retried.booking.razorpayOrderId, booking.razorpayOrderId);
  assert.equal(retried.booking.paymentStatus, 'CREATED');
  await assert.rejects(
    verifyBookingPayment(repository, booking.bookingId, 'guest-sub-1', {
      razorpay_order_id: booking.razorpayOrderId,
      razorpay_payment_id: 'pay_failed',
      razorpay_signature: `signed:${booking.razorpayOrderId}:pay_failed`,
    }, { paymentService }),
    (error) => error.code === 'PAYMENT_MISMATCH'
  );
});

test('concurrent retries converge on one current payment order', async () => {
  const repository = new MemoryRepository();
  const { booking, paymentService } = await startBooking(repository);
  await repository.markPaymentFailed(booking.bookingId, {
    orderId: booking.razorpayOrderId,
    paymentId: 'pay_failed',
    failureCode: 'CARD_DECLINED',
    nowEpoch: Math.floor(Date.now() / 1000),
  });

  const retries = await Promise.all([
    retryBookingPayment(repository, booking.bookingId, 'guest-sub-1', { paymentService }),
    retryBookingPayment(repository, booking.bookingId, 'guest-sub-1', { paymentService }),
  ]);
  const current = await repository.getBooking(booking.bookingId);

  assert.notEqual(current.razorpayOrderId, booking.razorpayOrderId);
  assert.equal(retries[0].booking.razorpayOrderId, current.razorpayOrderId);
  assert.equal(retries[1].booking.razorpayOrderId, current.razorpayOrderId);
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
  const { booking, paymentService } = await startBooking(repository);
  await captureBooking(repository, booking, paymentService);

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
  const { booking, paymentService } = await startBooking(repository);
  await captureBooking(repository, booking, paymentService);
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

test('booking confirmation email is sent only after payment verification', async () => {
  const repository = new MemoryRepository();
  const messages = [];
  const { booking, paymentService } = await startBooking(repository);
  assert.equal(messages.length, 0);

  const confirmed = await captureBooking(repository, booking, paymentService, {
    emailSender: async (message) => messages.push(message),
  });
  assert.equal(confirmed.status, 'CONFIRMED');
  assert.equal(messages.length, 1);
  assert.equal(messages[0].booking.bookingId, booking.bookingId);
});
