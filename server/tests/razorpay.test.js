import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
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
import { startTestServer } from './server-harness.js';

const TEST_PAYMENT_CONFIG = {
  mode: 'test',
  razorpayKeyId: 'rzp_test_key_id',
  razorpayKeySecret: 'test_api_secret_do_not_log',
  razorpayWebhookSecret: 'test_webhook_secret_do_not_log',
};

function createFailingRazorpayService(providerError, logs = []) {
  return createRazorpayService({
    config: TEST_PAYMENT_CONFIG,
    logger: {
      error: (event, fields) => logs.push({ event, fields }),
    },
    clientFactory: (options) => {
      assert.equal(options.key_id, TEST_PAYMENT_CONFIG.razorpayKeyId);
      assert.equal(options.key_secret, TEST_PAYMENT_CONFIG.razorpayKeySecret);
      return { orders: { create: async () => { throw providerError; } } };
    },
  });
}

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
  assert.ok(orderRequests[0].receipt.length <= 40);
  assert.match(orderRequests[0].receipt, /^admin-[a-f0-9]{32}$/);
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
    requestId: 'not-an-order-field',
  });
  const callbackSignature = hmac(secret, `${order.id}|pay_test_1`);
  const rawBody = Buffer.from('{"event":"payment.captured"}');

  assert.equal(order.id, 'order_test_1');
  assert.deepEqual(requests[0], {
    amount: 12500,
    currency: 'INR',
    receipt: 'receipt_test_1',
    partial_payment: false,
    notes: { purpose: 'booking', bookingId: 'booking-test' },
  });
  assert.equal(requests[0].partial_payment, false);
  assert.equal(requests[0].notes.bookingId, 'booking-test');
  assert.equal(service.getCheckoutKeyId(), 'rzp_test_key_id');
  assert.equal(service.verifyCheckoutSignature(order.id, 'pay_test_1', callbackSignature), true);
  assert.equal(service.verifyCheckoutSignature(order.id, 'pay_test_1', '00'), false);
  assert.equal(service.verifyWebhookSignature(rawBody, hmac(webhookSecret, rawBody)), true);
  assert.equal(service.verifyWebhookSignature(rawBody, 'bad-signature'), false);
});

test('Razorpay order creation classifies provider authentication and request errors', async () => {
  const cases = [
    {
      providerError: {
        statusCode: 401,
        error: {
          code: 'AUTHENTICATION_ERROR',
          source: 'business',
          step: 'authentication',
          reason: 'incorrect_api_credentials',
          description: 'Sensitive provider response must not be exposed.',
        },
      },
      code: 'RAZORPAY_AUTHENTICATION_FAILED',
      status: 503,
    },
    {
      providerError: {
        statusCode: 400,
        error: { code: 'BAD_REQUEST_ERROR', source: 'business', step: 'validation', reason: 'input_validation_failed' },
      },
      code: 'RAZORPAY_INVALID_REQUEST',
      status: 502,
    },
    {
      providerError: {
        statusCode: 404,
        error: { code: 'BAD_REQUEST_ERROR' },
      },
      code: 'RAZORPAY_INVALID_REQUEST',
      status: 502,
    },
  ];

  for (const { providerError, code, status } of cases) {
    const logs = [];
    const service = createFailingRazorpayService(providerError, logs);
    await assert.rejects(
      service.createOrder({
        amount: 12500,
        currency: 'INR',
        receipt: 'receipt_test_1',
        requestId: 'order-correlation-1',
      }),
      (error) => error.code === code &&
        error.status === status &&
        error.cause === providerError
    );
    assert.deepEqual(logs[0], {
      event: 'razorpay.order_create_failed',
      fields: {
        requestId: 'order-correlation-1',
        errorName: 'ProviderError',
        httpStatus: providerError.statusCode,
        providerErrorCode: providerError.error.code,
        providerErrorSource: providerError.error.source,
        providerErrorStep: providerError.error.step,
        providerErrorReason: providerError.error.reason,
        category: code === 'RAZORPAY_AUTHENTICATION_FAILED' ? 'authentication' : 'invalid_request',
      },
    });
  }
});

test('Razorpay order creation distinguishes DNS failures and timeouts', async () => {
  const networkError = new Error('DNS diagnostic must remain internal.');
  networkError.code = 'ENOTFOUND';
  const timeoutError = new Error('Timeout diagnostic must remain internal.');
  timeoutError.code = 'ETIMEDOUT';

  for (const { providerError, code, status } of [
    { providerError: networkError, code: 'RAZORPAY_DNS_ERROR', status: 503 },
    { providerError: timeoutError, code: 'RAZORPAY_TIMEOUT', status: 504 },
  ]) {
    const logs = [];
    const service = createFailingRazorpayService(providerError, logs);
    await assert.rejects(
      service.createOrder({
        amount: 12500,
        currency: 'INR',
        receipt: 'receipt_test_1',
        requestId: 'order-correlation-2',
      }),
      (error) => error.code === code && error.status === status && error.cause === providerError
    );
    assert.equal(logs[0].fields.errorName, 'Error');
    assert.equal(logs[0].fields.category, code === 'RAZORPAY_DNS_ERROR' ? 'dns_failure' : 'timeout');
  }
});

test('Razorpay order creation distinguishes network and service failures', async () => {
  const networkError = new Error('Connection details remain internal.');
  networkError.code = 'ECONNRESET';
  const cases = [
    { providerError: networkError, code: 'RAZORPAY_NETWORK_ERROR', category: 'network_failure' },
    {
      providerError: { statusCode: 503, error: { code: 'SERVER_ERROR' } },
      code: 'RAZORPAY_SERVICE_ERROR',
      category: 'service_error',
    },
  ];

  for (const { providerError, code, category } of cases) {
    const logs = [];
    const service = createFailingRazorpayService(providerError, logs);
    await assert.rejects(
      service.createOrder({
        amount: 12500,
        currency: 'INR',
        receipt: 'receipt_test_1',
        requestId: 'order-correlation-4',
      }),
      (error) => error.code === code
    );
    assert.equal(logs[0].fields.category, category);
  }
});

test('Razorpay rejects malformed order data and logs only safe failure fields', async () => {
  const sensitiveValues = [
    TEST_PAYMENT_CONFIG.razorpayKeySecret,
    TEST_PAYMENT_CONFIG.razorpayWebhookSecret,
    'Bearer private-authorization-header',
    'cardholder@example.test',
    '4111111111111111',
  ];
  const logs = [];
  const service = createRazorpayService({
    config: TEST_PAYMENT_CONFIG,
    logger: { error: (event, fields) => logs.push({ event, fields }) },
    clientFactory: () => ({
      orders: {
        create: async () => ({
          id: 'order_test_1',
          amount: 1,
          currency: 'INR',
          status: 'created',
          description: sensitiveValues.join(' '),
        }),
      },
    }),
  });

  await assert.rejects(
    service.createOrder({
      amount: 12500,
      currency: 'INR',
      receipt: 'receipt_test_1',
      requestId: 'order-correlation-3',
    }),
    (error) => error.code === 'RAZORPAY_ORDER_INVALID' &&
      error.cause instanceof Error
  );
  assert.equal(logs[0].event, 'razorpay.order_create_failed');
  assert.equal(logs[0].fields.requestId, 'order-correlation-3');
  assert.equal(logs[0].fields.category, 'invalid_order_response');
  assert.doesNotMatch(JSON.stringify(logs), /test_api_secret_do_not_log|test_webhook_secret_do_not_log|Authorization|cardholder@example\.test|4111111111111111/);
});

test('order creation enforces Test Mode credentials and API request constraints', async () => {
  const invalidConfigurations = [
    { ...TEST_PAYMENT_CONFIG, mode: 'live' },
    { ...TEST_PAYMENT_CONFIG, razorpayKeyId: 'rzp_live_key_id' },
    { ...TEST_PAYMENT_CONFIG, razorpayKeySecret: '' },
  ];
  for (const config of invalidConfigurations) {
    let clientCreated = false;
    const service = createRazorpayService({
      config,
      clientFactory: () => {
        clientCreated = true;
        throw new Error('The SDK client must not be created.');
      },
    });
    await assert.rejects(
      service.createOrder({ amount: 100, currency: 'INR', receipt: 'receipt' }),
      (error) => error.code === (
        config.mode !== 'test' || !config.razorpayKeyId.startsWith('rzp_test_')
          ? 'PAYMENT_MODE_UNSUPPORTED'
          : 'PAYMENT_NOT_CONFIGURED'
      )
    );
    assert.equal(clientCreated, false);
  }

  let requests = 0;
  const service = createRazorpayService({
    config: TEST_PAYMENT_CONFIG,
    clientFactory: () => ({
      orders: { create: async () => { requests += 1; } },
    }),
  });
  for (const input of [
    { amount: 0, currency: 'INR', receipt: 'receipt' },
    { amount: 100, currency: 'USD', receipt: 'receipt', testPaymentId: 'test-id' },
    { amount: 100, currency: 'INR', receipt: 'r'.repeat(41) },
  ]) {
    await assert.rejects(
      service.createOrder(input),
      (error) => error.code === 'INVALID_PAYMENT_ORDER'
    );
  }
  assert.equal(requests, 0);
});

test('admin test-payment API returns a safe categorized error and correlates provider logs', async (context) => {
  const providerError = {
    statusCode: 401,
    error: {
      code: 'AUTHENTICATION_ERROR',
      source: 'business',
      step: 'authentication',
      reason: 'incorrect_api_credentials',
      description: [
        TEST_PAYMENT_CONFIG.razorpayKeySecret,
        TEST_PAYMENT_CONFIG.razorpayWebhookSecret,
        'Bearer private-authorization-header',
        'cardholder@example.test',
      ].join(' '),
    },
  };
  const paymentLogs = [];
  const paymentService = createFailingRazorpayService(providerError, paymentLogs);
  const csrfToken = 'test-csrf-token';
  const repository = {
    async getUserById() {
      return {
        userId: 'admin-test-user',
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
        authVersion: 0,
        firstName: 'Test',
        lastName: 'Admin',
        email: 'admin@example.test',
      };
    },
  };
  const app = createApp({
    repository,
    authService: {
      async getSession() {
        return {
          userId: 'admin-test-user',
          authVersion: 0,
          expiresAtEpoch: Math.floor(Date.now() / 1000) + 60,
          lastActivityAt: new Date().toISOString(),
          csrfHash: createHash('sha256').update(csrfToken).digest('hex'),
        };
      },
    },
    paymentService,
  });
  const { baseUrl } = await startTestServer(context, app);
  const capturedErrors = [];
  const originalConsoleError = console.error;
  console.error = (...args) => capturedErrors.push(args.join(' '));
  try {
    const response = await fetch(`${baseUrl}/api/admin/test-payments/order`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:5173',
        cookie: `elara_session=test-session; elara_csrf=${csrfToken}`,
        'x-csrf-token': csrfToken,
        'x-request-id': 'test-order-request-42',
      },
      body: JSON.stringify({ amount: 100 }),
    });
    const responseBody = await response.text();

    assert.equal(response.status, 503);
    assert.equal(response.headers.get('x-request-id'), 'test-order-request-42');
    assert.equal(JSON.parse(responseBody).error.code, 'RAZORPAY_AUTHENTICATION_FAILED');
    assert.match(JSON.parse(responseBody).error.message, /Test Mode payment credentials/);
    assert.equal(paymentLogs[0].fields.requestId, 'test-order-request-42');
    assert.doesNotMatch(
      responseBody,
      /test_api_secret_do_not_log|test_webhook_secret_do_not_log|Authorization|cardholder@example\.test|incorrect_api_credentials|stack/i
    );
    assert.doesNotMatch(
      `${responseBody}\n${capturedErrors.join('\n')}\n${JSON.stringify(paymentLogs)}`,
      /test_api_secret_do_not_log|test_webhook_secret_do_not_log|private-authorization-header|cardholder@example\.test|at createOrder/i
    );
  } finally {
    console.error = originalConsoleError;
  }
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

test('razorpay service rejects Razorpay account or key IDs configured as RAZORPAY_KEY_SECRET', async () => {
  let called = false;
  const service = createRazorpayService({
    config: {
      mode: 'test',
      razorpayKeyId: 'rzp_test_example123',
      razorpayKeySecret: 'acc_example1234567',
      razorpayWebhookSecret: '',
    },
    clientFactory: () => {
      called = true;
      return { orders: { create: async () => ({}) } };
    },
  });

  await assert.rejects(
    () =>
      service.createOrder({
        amount: 1000,
        currency: 'INR',
        receipt: 'admin-test-1',
        testPaymentId: 'tp-1',
      }),
    (error) => {
      assert.equal(error.status, 503);
      assert.equal(error.code, 'RAZORPAY_AUTHENTICATION_FAILED');
      assert.match(error.message, /API Key Secret/);
      return true;
    }
  );
  assert.equal(called, false);
});
