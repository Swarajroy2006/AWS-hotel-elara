import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { MemoryRepository } from '../src/repositories/memory-repository.js';
import { createApp } from '../src/app.js';
import {
  createAdminTestPaymentOrder,
  createBooking,
  processRazorpayWebhook,
  retryBookingPayment,
  verifyAdminTestPayment,
} from '../src/services/booking-payment-service.js';
import { createRazorpayService } from '../src/services/razorpay-service.js';
import { validatePaymentEnvironment } from '../src/config/environment.js';
import {
  adminTestPaymentOrderSchema,
  bookingSchema,
  paymentVerificationSchema,
} from '../src/validators/schemas.js';

function hmac(secret, value) {
  return createHmac('sha256', secret).update(value).digest('hex');
}

function createGateway() {
  const webhookSecret = 'test_webhook_secret';
  const payments = new Map();
  let orderNumber = 0;
  return {
    payments,
    isCheckoutConfigured: () => true,
    getCheckoutKeyId: () => 'rzp_test_public_key',
    async createOrder(input) {
      orderNumber += 1;
      return {
        id: `order_webhook_${orderNumber}`,
        amount: input.amount,
        currency: input.currency,
        status: 'created',
      };
    },
    verifyCheckoutSignature: () => true,
    verifyWebhookSignature: (rawBody, signature) => signature === hmac(webhookSecret, rawBody),
    async fetchPayment(paymentId) {
      const payment = payments.get(paymentId);
      if (!payment) throw new Error('Payment not found.');
      return payment;
    },
  };
}

function futureRequest() {
  const checkIn = new Date();
  checkIn.setUTCDate(checkIn.getUTCDate() + 30);
  const checkOut = new Date(checkIn);
  checkOut.setUTCDate(checkOut.getUTCDate() + 2);
  return {
    roomId: 'elara-canopy-suite',
    checkIn: checkIn.toISOString().slice(0, 10),
    checkOut: checkOut.toISOString().slice(0, 10),
    guests: 2,
    userId: 'webhook-guest',
    profile: { email: 'webhook@example.test', firstName: 'Webhook' },
  };
}

function capturedEvent(booking, paymentId = 'pay_webhook_1') {
  return {
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: paymentId,
          order_id: booking.razorpayOrderId,
          amount: booking.paymentAmount,
          currency: booking.currency,
        },
      },
    },
  };
}

test('payment configuration rejects live mode and live keys at startup', () => {
  assert.throws(
    () => validatePaymentEnvironment({
      payment: {
        mode: 'live',
        razorpayKeyId: '',
        holdMinutes: 15,
      },
    }),
    /PAYMENT_MODE=test/
  );
  assert.throws(
    () => validatePaymentEnvironment({
      payment: {
        mode: 'test',
        razorpayKeyId: 'rzp_live_secretless',
        holdMinutes: 15,
      },
    }),
    /rzp_test_/
  );
});

test('booking and verification schemas reject client-supplied trusted payment fields', () => {
  const request = futureRequest();
  assert.throws(() => bookingSchema.parse({
    roomId: request.roomId,
    checkIn: request.checkIn,
    checkOut: request.checkOut,
    guests: request.guests,
    amount: 1,
    currency: 'USD',
    userId: 'other',
  }));
  assert.throws(() => paymentVerificationSchema.parse({
    razorpay_order_id: 'order_test1',
    razorpay_payment_id: 'pay_test1',
    razorpay_signature: 'a'.repeat(64),
    amount: 1,
  }));
  assert.doesNotThrow(() => paymentVerificationSchema.parse({
    razorpay_order_id: 'order_test1',
    razorpay_payment_id: 'pay_test1',
    razorpay_signature: 'a'.repeat(64),
  }));
});

test('admin test payment order schema only accepts positive whole INR amounts', () => {
  assert.deepEqual(adminTestPaymentOrderSchema.parse({ amount: 4500 }), { amount: 4500 });
  assert.equal(adminTestPaymentOrderSchema.safeParse({ amount: 0 }).success, false);
  assert.equal(adminTestPaymentOrderSchema.safeParse({ amount: 1.5 }).success, false);
  assert.equal(
    adminTestPaymentOrderSchema.safeParse({ amount: Number.MAX_SAFE_INTEGER }).success,
    false
  );
});

test('admin test payment creates an INR order and verifies captured payment server-side', async () => {
  const orderRequests = [];
  const paymentService = {
    async createOrder(input) {
      orderRequests.push(input);
      return {
        id: 'order_admin_test_1',
        amount: input.amount,
        currency: input.currency,
        status: 'created',
      };
    },
    getCheckoutKeyId: () => 'rzp_test_public_key',
    verifyCheckoutSignature: () => true,
    fetchOrder: async (orderId) => ({
      id: orderId,
      amount: 450000,
      currency: 'INR',
      notes: { purpose: 'admin-test' },
    }),
    fetchPayment: async (paymentId) => ({
      id: paymentId,
      order_id: 'order_admin_test_1',
      amount: 450000,
      currency: 'INR',
      status: 'captured',
      captured: true,
    }),
  };
  const checkout = await createAdminTestPaymentOrder(4500, {
    firstName: 'Test',
    lastName: 'Admin',
    email: 'admin@example.test',
  }, { paymentService });
  const payment = await verifyAdminTestPayment({
    razorpay_order_id: checkout.orderId,
    razorpay_payment_id: 'pay_admin_test_1',
    razorpay_signature: 'a'.repeat(64),
  }, { paymentService });

  assert.equal(orderRequests[0].amount, 450000);
  assert.equal(orderRequests[0].currency, 'INR');
  assert.match(orderRequests[0].testPaymentId, /^[0-9a-f-]{36}$/);
  assert.equal(checkout.keyId, 'rzp_test_public_key');
  assert.deepEqual(payment, {
    paymentId: 'pay_admin_test_1',
    amount: 450000,
    currency: 'INR',
    status: 'CAPTURED',
  });
});

test('admin test payment rejects unrelated orders and uncaptured payments', async () => {
  const paymentService = {
    verifyCheckoutSignature: () => true,
    fetchOrder: async () => ({
      id: 'order_admin_test_1',
      amount: 450000,
      currency: 'INR',
      notes: { purpose: 'booking' },
    }),
    fetchPayment: async () => {
      throw new Error('Unrelated order must be rejected before payment fetch.');
    },
  };
  await assert.rejects(
    verifyAdminTestPayment({
      razorpay_order_id: 'order_admin_test_1',
      razorpay_payment_id: 'pay_admin_test_1',
      razorpay_signature: 'a'.repeat(64),
    }, { paymentService }),
    (error) => error.code === 'PAYMENT_MISMATCH'
  );

  paymentService.fetchOrder = async () => ({
    id: 'order_admin_test_1',
    amount: 450000,
    currency: 'INR',
    notes: { purpose: 'admin-test' },
  });
  paymentService.fetchPayment = async () => ({
    id: 'pay_admin_test_1',
    order_id: 'order_admin_test_1',
    amount: 450000,
    currency: 'INR',
    status: 'authorized',
    captured: false,
  });
  await assert.rejects(
    verifyAdminTestPayment({
      razorpay_order_id: 'order_admin_test_1',
      razorpay_payment_id: 'pay_admin_test_1',
      razorpay_signature: 'a'.repeat(64),
    }, { paymentService }),
    (error) => error.code === 'PAYMENT_NOT_CAPTURED'
  );
});

test('official SDK wrapper uses test credentials and verifies checkout and webhook HMACs', async () => {
  const requests = [];
  const secret = 'test_api_secret';
  const webhookSecret = 'test_webhook_secret';
  const service = createRazorpayService({
    config: {
      mode: 'test',
      razorpayKeyId: 'rzp_test_key_id',
      razorpayKeySecret: secret,
      razorpayWebhookSecret: webhookSecret,
    },
    clientFactory: (options) => {
      assert.equal(options.key_id, 'rzp_test_key_id');
      assert.equal(options.key_secret, secret);
      return {
        orders: {
          create: async (input) => {
            requests.push(input);
            return { id: 'order_test_1', amount: input.amount, currency: input.currency, status: 'created' };
          },
        },
        payments: {
          fetch: async (paymentId) => ({ id: paymentId }),
        },
      };
    },
  });
  const order = await service.createOrder({
    amount: 12500,
    currency: 'INR',
    receipt: 'receipt_test_1',
    bookingId: 'booking-test',
  });
  const callbackSignature = hmac(secret, `${order.id}|pay_test_1`);
  const rawBody = Buffer.from('{"event":"payment.captured"}');

  assert.equal(order.id, 'order_test_1');
  assert.equal(requests[0].partial_payment, false);
  assert.equal(requests[0].notes.bookingId, 'booking-test');
  assert.equal(service.getCheckoutKeyId(), 'rzp_test_key_id');
  assert.equal(service.verifyCheckoutSignature(order.id, 'pay_test_1', callbackSignature), true);
  assert.equal(service.verifyCheckoutSignature(order.id, 'pay_test_1', '00'), false);
  assert.equal(service.verifyWebhookSignature(rawBody, hmac(webhookSecret, rawBody)), true);
  assert.equal(service.verifyWebhookSignature(rawBody, 'bad-signature'), false);
});

test('missing test credentials fail checkout without creating an order', async () => {
  const service = createRazorpayService({
    config: {
      mode: 'test',
      razorpayKeyId: '',
      razorpayKeySecret: '',
      razorpayWebhookSecret: '',
    },
    clientFactory: () => {
      throw new Error('Client must not be created without credentials.');
    },
  });

  await assert.rejects(
    service.createOrder({ amount: 10000, currency: 'INR', receipt: 'receipt', bookingId: 'booking' }),
    (error) => error.code === 'PAYMENT_NOT_CONFIGURED'
  );
  assert.throws(
    () => service.verifyWebhookSignature(Buffer.from('{}'), 'a'.repeat(64)),
    (error) => error.code === 'PAYMENT_WEBHOOK_NOT_CONFIGURED'
  );
});

test('captured webhook verifies provider state, confirms once, and deduplicates events', async () => {
  const repository = new MemoryRepository();
  const paymentService = createGateway();
  const { booking } = await createBooking(repository, futureRequest(), { paymentService });
  const event = capturedEvent(booking);
  paymentService.payments.set('pay_webhook_1', {
    id: 'pay_webhook_1',
    order_id: booking.razorpayOrderId,
    amount: booking.paymentAmount,
    currency: booking.currency,
    status: 'captured',
    captured: true,
  });
  let confirmations = 0;
  const options = {
    paymentService,
    emailSender: async () => { confirmations += 1; },
  };

  const result = await processRazorpayWebhook(repository, 'evt_webhook_1', event, options);
  const duplicate = await processRazorpayWebhook(repository, 'evt_webhook_1', event, options);
  const distinctDelivery = await processRazorpayWebhook(repository, 'evt_webhook_2', event, options);

  assert.deepEqual(result, { duplicate: false, processed: true });
  assert.deepEqual(duplicate, { duplicate: true, processed: false });
  assert.deepEqual(distinctDelivery, { duplicate: false, processed: true });
  assert.equal((await repository.getBooking(booking.bookingId)).status, 'CONFIRMED');
  assert.equal(confirmations, 1);
});

test('failed webhook updates payment state without confirming, then permits a retry', async () => {
  const repository = new MemoryRepository();
  const paymentService = createGateway();
  const { booking } = await createBooking(repository, futureRequest(), { paymentService });
  const event = capturedEvent(booking, 'pay_failed_webhook');
  event.event = 'payment.failed';
  paymentService.payments.set('pay_failed_webhook', {
    id: 'pay_failed_webhook',
    order_id: booking.razorpayOrderId,
    amount: booking.paymentAmount,
    currency: booking.currency,
    status: 'failed',
    captured: false,
    error_code: 'CARD_DECLINED',
  });

  const result = await processRazorpayWebhook(repository, 'evt_failed_1', event, { paymentService });
  const updated = await repository.getBooking(booking.bookingId);
  const retry = await retryBookingPayment(
    repository,
    booking.bookingId,
    booking.userId,
    { paymentService }
  );

  assert.equal(result.processed, true);
  assert.equal(updated.status, 'PENDING_PAYMENT');
  assert.equal(updated.paymentStatus, 'FAILED');
  assert.equal(retry.booking.paymentStatus, 'CREATED');
  assert.notEqual(retry.booking.razorpayOrderId, booking.razorpayOrderId);
});

test('signed webhook endpoint validates the raw body before JSON parsing and requires no guest session', async (context) => {
  const repository = new MemoryRepository();
  const paymentService = createGateway();
  const { booking } = await createBooking(repository, futureRequest(), { paymentService });
  const event = capturedEvent(booking, 'pay_http_1');
  paymentService.payments.set('pay_http_1', {
    id: 'pay_http_1',
    order_id: booking.razorpayOrderId,
    amount: booking.paymentAmount,
    currency: booking.currency,
    status: 'captured',
    captured: true,
  });
  const server = createApp({ repository, paymentService }).listen(0);
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  await new Promise((resolve) => server.once('listening', resolve));
  const rawBody = JSON.stringify(event);
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/webhooks/razorpay`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-razorpay-event-id': 'evt_http_1',
      'x-razorpay-signature': hmac('test_webhook_secret', rawBody),
    },
    body: rawBody,
  });
  const data = await response.json();
  const invalidSignatureResponse = await fetch(
    `http://127.0.0.1:${server.address().port}/api/webhooks/razorpay`,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-event-id': 'evt_http_invalid',
        'x-razorpay-signature': 'invalid',
      },
      body: rawBody,
    }
  );

  assert.equal(response.status, 200);
  assert.equal(data.processed, true);
  assert.equal(invalidSignatureResponse.status, 400);
  assert.equal((await repository.getBooking(booking.bookingId)).status, 'CONFIRMED');
});
