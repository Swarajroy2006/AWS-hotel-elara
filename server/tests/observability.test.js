import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { GetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { createApp } from '../src/app.js';
import { environment } from '../src/config/environment.js';
import { MemoryRepository } from '../src/repositories/memory-repository.js';
import { hashPassword } from '../src/services/password-service.js';
import { createBooking, simulateBookingPayment } from '../src/services/booking-payment-service.js';
import { createTestOtpService } from '../src/services/otp-test-service.js';
import { logger, redact } from '../src/utils/logger.js';
import { getRequestId, runWithRequestContext } from '../src/observability/request-context.js';
import { getMetricsSnapshot, metricsRegistry, resetMetrics } from '../src/observability/metrics.js';
import { errorAggregator } from '../src/observability/error-aggregator.js';
import { AlertManager } from '../src/observability/alerts.js';
import { getProviderStatuses, recordProviderOutcome, resetHealthState } from '../src/observability/health.js';
import { sendDynamoCommand } from '../src/observability/dynamodb-metrics.js';

async function startServer(repository) {
  const app = createApp({ repository });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}/api`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function createSessionCookie(repository, { userId, email, role, firstName = 'Test', lastName = 'User' }) {
  const now = new Date().toISOString();
  await repository.createUser({
    userId,
    firstName,
    lastName,
    email,
    normalizedEmail: email.toLowerCase(),
    phoneNumber: '',
    normalizedPhoneNumber: '',
    primaryChannel: 'email',
    passwordHash: await hashPassword('StrongPass#2027'),
    role,
    emailVerified: true,
    phoneVerified: false,
    accountStatus: 'ACTIVE',
    authVersion: 0,
    createdAt: now,
    updatedAt: now,
  });
  const sessionToken = randomBytes(32).toString('base64url');
  const csrfToken = randomBytes(32).toString('base64url');
  const nowEpoch = Math.floor(Date.now() / 1000);
  await repository.createSession({
    sessionId: randomUUID(),
    tokenHash: createHash('sha256').update(sessionToken).digest('hex'),
    csrfHash: createHash('sha256').update(csrfToken).digest('hex'),
    userId,
    role,
    authVersion: 0,
    expiresAtEpoch: nowEpoch + 3600,
    lastActiveAtEpoch: nowEpoch,
    createdAt: now,
    updatedAt: now,
  });
  return `elara_session=${sessionToken}`;
}

test('request ID generation, validation, AsyncLocalStorage propagation, and response header', async () => {
  resetMetrics();
  errorAggregator.reset();
  const repository = new MemoryRepository();
  const { baseUrl, close } = await startServer(repository);
  try {
    const validRes = await fetch(`${baseUrl}/health/live`, {
      headers: { 'x-request-id': 'req-valid_123.abc:1' },
    });
    assert.equal(validRes.status, 200);
    assert.equal(validRes.headers.get('x-request-id'), 'req-valid_123.abc:1');

    const invalidRes = await fetch(`${baseUrl}/health/live`, {
      headers: { 'x-request-id': 'bad request id with spaces!' },
    });
    assert.equal(invalidRes.status, 200);
    const generated = invalidRes.headers.get('x-request-id');
    assert.ok(generated && /^[0-9a-f-]{36}$/i.test(generated));

    await runWithRequestContext({ requestId: 'ctx-prop-99' }, async () => {
      await Promise.resolve();
      assert.equal(getRequestId(), 'ctx-prop-99');
    });
  } finally {
    await close();
  }
});

test('logger redacts secrets, OTPs, emails, phones, cookies, auth headers, and query params', () => {
  const redacted = redact({
    authorization: 'Bearer super-secret-jwt',
    cookie: 'elara_session=secret',
    indiahostKey: 'ih-secret-123',
    brevoApiKey: 'xkeysib-secret',
    smtpPass: 'smtp-secret',
    otp: '123456',
    url: 'https://otp.indiahost.org/send_otp.php?mobile=9876543210&otp=123456&key=secret',
    note: 'Contact guest@example.com or +91 9876543210 with verification code 654321',
  });
  assert.equal(redacted.authorization, '[REDACTED]');
  assert.equal(redacted.cookie, '[REDACTED]');
  assert.equal(redacted.indiahostKey, '[REDACTED]');
  assert.equal(redacted.brevoApiKey, '[REDACTED]');
  assert.equal(redacted.smtpPass, '[REDACTED]');
  assert.equal(redacted.otp, '[REDACTED]');
  assert.ok(!redacted.url.includes('9876543210'));
  assert.ok(!redacted.url.includes('secret'));
  assert.ok(redacted.url.includes('[REDACTED_QUERY]'));
  assert.ok(!redacted.note.includes('guest@example.com'));
  assert.ok(!redacted.note.includes('9876543210'));
  assert.ok(!redacted.note.includes('654321'));

  const originalInfo = console.info;
  const lines = [];
  console.info = (msg) => lines.push(msg);
  try {
    runWithRequestContext({ requestId: 'log-ctx-42' }, () => {
      logger.info('test.event', { safeField: 'ok' });
    });
  } finally {
    console.info = originalInfo;
  }
  const parsed = JSON.parse(lines[0]);
  assert.equal(parsed.requestId, 'log-ctx-42');
  assert.equal(parsed.safeField, 'ok');
});

test('HTTP metrics record requests and latency without double-counting', async () => {
  resetMetrics();
  const repository = new MemoryRepository();
  const { baseUrl, close } = await startServer(repository);
  try {
    await fetch(`${baseUrl}/health/live`);
    await fetch(`${baseUrl}/nonexistent-route-for-test`);

    const total = metricsRegistry.getCounterTotal('http_requests_total');
    const fourXx = metricsRegistry.getCounterTotal('http_4xx_total');
    const latency = metricsRegistry.getHistogramSummary('http_request_duration_ms');
    const snapshot = getMetricsSnapshot();

    assert.equal(total, 2);
    assert.equal(fourXx, 1);
    assert.equal(latency.count, 2);
    assert.equal(snapshot.runtimeLocal, true);
  } finally {
    await close();
  }
});

test('booking and simulated payment metrics record success, failure, and retry', async () => {
  resetMetrics();
  const repository = new MemoryRepository();
  const checkIn = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
  const checkOut = new Date(Date.now() + 22 * 86400000).toISOString().slice(0, 10);

  const { booking } = await createBooking(repository, {
    roomId: 'elara-canopy-suite',
    checkIn,
    checkOut,
    adults: 2,
    children: 0,
    userId: 'guest-obs-1',
    profile: { email: 'guest@example.test', firstName: 'Asha' },
  });
  assert.equal(metricsRegistry.getCounterTotal('bookings_created_total'), 1);

  await runWithRequestContext({ requestId: 'fail-pay-req-1' }, async () => {
    await simulateBookingPayment(repository, booking.bookingId, 'guest-obs-1', 'failure');
  });
  assert.equal(metricsRegistry.getCounterTotal('payment_failure_total'), 1);

  const updated = await repository.getBooking(booking.bookingId);
  const failedEvent = updated.timeline.find((e) => e.type === 'PAYMENT_FAILED');
  assert.equal(failedEvent.requestId, 'fail-pay-req-1');

  await simulateBookingPayment(
    repository,
    booking.bookingId,
    'guest-obs-1',
    'success',
    { emailSender: async () => ({ messageId: 'msg-1' }) }
  ).catch(() => {});
  // Retry first, then succeed
  const { retryBookingPayment } = await import('../src/services/booking-payment-service.js');
  await retryBookingPayment(repository, booking.bookingId, 'guest-obs-1');
  assert.equal(metricsRegistry.getCounterTotal('payment_retry_total'), 1);

  const confirmed = await simulateBookingPayment(
    repository,
    booking.bookingId,
    'guest-obs-1',
    'success',
    { emailSender: async () => ({ messageId: 'msg-2' }) }
  );
  assert.equal(confirmed.paymentStatus, 'SIMULATED');
  assert.equal(metricsRegistry.getCounterTotal('payment_success_total'), 1);
  assert.equal(metricsRegistry.getCounterTotal('bookings_confirmed_total'), 1);
});

test('admin operational endpoints enforce auth, return safe failed payments, grouped errors, and health', async () => {
  resetMetrics();
  errorAggregator.reset();
  resetHealthState();
  const repository = new MemoryRepository();
  const guestCookie = await createSessionCookie(repository, {
    userId: 'guest-op-1',
    email: 'guest-op@elara.test',
    role: 'GUEST',
  });
  const adminCookie = await createSessionCookie(repository, {
    userId: 'admin-op-1',
    email: 'admin-op@elara.test',
    role: 'ADMIN',
  });

  const checkIn = new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10);
  const checkOut = new Date(Date.now() + 27 * 86400000).toISOString().slice(0, 10);
  const { booking } = await createBooking(repository, {
    roomId: 'elara-canopy-suite',
    checkIn,
    checkOut,
    adults: 2,
    children: 0,
    userId: 'guest-op-1',
    profile: { email: 'secret-guest@elara.test', firstName: 'SecretName' },
  });
  await runWithRequestContext({ requestId: 'req-failed-pay-99' }, async () => {
    await simulateBookingPayment(repository, booking.bookingId, 'guest-op-1', 'failure');
  });

  const { baseUrl, close } = await startServer(repository);
  try {
    // Authorization checks
    const unauthHealth = await fetch(`${baseUrl}/admin/operations/health`);
    assert.equal(unauthHealth.status, 401);
    const guestHealth = await fetch(`${baseUrl}/admin/operations/health`, {
      headers: { cookie: guestCookie },
    });
    assert.equal(guestHealth.status, 403);
    const guestFailedPay = await fetch(`${baseUrl}/admin/operations/failed-payments`, {
      headers: { cookie: guestCookie },
    });
    assert.equal(guestFailedPay.status, 403);

    // Trigger an error for aggregation
    await fetch(`${baseUrl}/unknown-obs-endpoint`);

    // Admin health
    const healthRes = await fetch(`${baseUrl}/admin/operations/health`, {
      headers: { cookie: adminCookie },
    });
    assert.equal(healthRes.status, 200);
    const healthBody = await healthRes.json();
    assert.equal(healthBody.success, true);
    assert.equal(healthBody.health.metrics.runtimeLocal, true);
    assert.ok(healthBody.health.providers.email);
    assert.ok(healthBody.health.providers.sms);

    // Admin errors
    const errRes = await fetch(`${baseUrl}/admin/operations/errors?errorCode=ROUTE_NOT_FOUND&limit=10`, {
      headers: { cookie: adminCookie },
    });
    assert.equal(errRes.status, 200);
    const errBody = await errRes.json();
    assert.ok(errBody.errors.items.some((e) => e.errorCode === 'ROUTE_NOT_FOUND'));

    // Admin failed payments
    const fpRes = await fetch(`${baseUrl}/admin/operations/failed-payments?paymentStatus=FAILED&limit=10&offset=0`, {
      headers: { cookie: adminCookie },
    });
    assert.equal(fpRes.status, 200);
    const fpBody = await fpRes.json();
    assert.equal(fpBody.failedPayments.total, 1);
    const record = fpBody.failedPayments.items[0];
    assert.equal(record.isSimulated, true);
    assert.equal(record.paymentMode, 'SIMULATED');
    assert.equal(record.failureCode, 'DEMO_PAYMENT_FAILED');
    assert.equal(record.requestId, 'req-failed-pay-99');
    assert.equal(record.guest, undefined);
    const serialized = JSON.stringify(fpBody);
    assert.ok(!serialized.includes('secret-guest@elara.test'));
    assert.ok(!serialized.includes('SecretName'));

    // Audit log recorded
    const auditResult = await repository.listAuditLogs({ action: 'OPERATIONS_FAILED_PAYMENTS_VIEWED' });
    assert.ok(auditResult.logs.length >= 1);
  } finally {
    await close();
  }
});

test('OTP delivery metrics and provider failure classification', async () => {
  resetMetrics();
  const repository = new MemoryRepository();
  const failingSmsService = createTestOtpService({
    smsSender: {
      async sendOtp() {
        const error = new Error('Timeout');
        error.code = 'SMS_DELIVERY_TIMEOUT';
        error.providerCategory = 'timeout';
        throw error;
      },
    },
    otpGenerator: () => '123456',
  });

  await assert.rejects(
    () => failingSmsService.sendOtp(repository, '+919876543210'),
    (err) => err.code === 'SMS_DELIVERY_TIMEOUT'
  );
  assert.equal(metricsRegistry.getCounterTotal('otp_requests_total'), 1);
  assert.equal(metricsRegistry.getCounterTotal('otp_delivery_failures_total'), 1);
});

test('DynamoDB command wrapper times commands and classifies conditional and throttle errors', async () => {
  resetMetrics();

  const mockClient = {
    async send(cmd) {
      if (cmd instanceof GetCommand) {
        return { Item: { id: '1' }, $metadata: { requestId: 'aws-req-1' } };
      }
      if (cmd instanceof TransactWriteCommand) {
        const err = new Error('Conditional failed');
        err.name = 'TransactionCanceledException';
        err.$metadata = { requestId: 'aws-req-2' };
        throw err;
      }
      const throttleErr = new Error('Throttled');
      throttleErr.name = 'ThrottlingException';
      throw throttleErr;
    },
  };

  const ok = await sendDynamoCommand(
    new GetCommand({ TableName: 't', Key: { PK: '1', SK: 'META' } }),
    { client: mockClient, operationGroup: 'booking' }
  );
  assert.equal(ok.Item.id, '1');
  assert.equal(metricsRegistry.getCounterTotal('dynamodb_operations_total'), 1);
  assert.equal(metricsRegistry.getHistogramSummary('dynamodb_operation_duration_ms').count, 1);

  await assert.rejects(() =>
    sendDynamoCommand(new TransactWriteCommand({ TransactItems: [] }), { client: mockClient })
  );
  assert.equal(metricsRegistry.getCounterTotal('dynamodb_conditional_failures_total'), 1);

  await assert.rejects(() =>
    sendDynamoCommand({ constructor: { name: 'QueryCommand' }, input: {} }, { client: mockClient })
  );
  assert.equal(metricsRegistry.getCounterTotal('dynamodb_throttles_total'), 1);
});

test('provider health cache respects TTL and avoids hammering external providers', async () => {
  resetHealthState();
  let verifyCalls = 0;
  const verifyFn = async () => {
    verifyCalls += 1;
    recordProviderOutcome('email', { outcome: 'success', verified: true, latencyMs: 5 });
    return { verified: true };
  };

  await getProviderStatuses({ verifyEmailFn: verifyFn });
  await getProviderStatuses({ verifyEmailFn: verifyFn });
  assert.equal(verifyCalls, 1);

  await getProviderStatuses({ forceRefresh: true, verifyEmailFn: verifyFn });
  assert.equal(verifyCalls, 2);
});

test('alert manager enforces cooldown and never fails requests on webhook failure', async () => {
  const prevEnabled = environment.observability.alertsEnabled;
  const prevUrl = environment.observability.alertWebhookUrl;
  let nowMs = 100000;
  let fetchCount = 0;
  const manager = new AlertManager({
    now: () => nowMs,
    fetchImpl: async () => {
      fetchCount += 1;
      throw new Error('Webhook network down');
    },
  });

  // Override config properties temporarily for unit test
  const obs = environment.observability;
  const mutableObs = { ...obs, alertsEnabled: true, alertWebhookUrl: 'https://alerts.example.test/hook' };
  Object.defineProperty(environment, 'observability', { value: mutableObs, configurable: true });

  try {
    const first = await manager.notify({
      alertName: 'elevated_5xx_rate',
      severity: 'critical',
      metricValue: 0.12,
      threshold: 0.05,
      dedupeKey: 'global',
      remediationHint: 'Check logs',
    });
    assert.equal(first.delivered, false);
    assert.equal(first.reason, 'webhook_delivery_failed');
    assert.equal(fetchCount, 2); // 2 bounded attempts

    // Cooldown prevents storm
    nowMs += 1000;
    const second = await manager.notify({
      alertName: 'elevated_5xx_rate',
      severity: 'critical',
      metricValue: 0.15,
      threshold: 0.05,
      dedupeKey: 'global',
    });
    assert.equal(second.delivered, false);
    assert.equal(second.reason, 'cooldown_active');
    assert.equal(fetchCount, 2);
  } finally {
    Object.defineProperty(environment, 'observability', {
      value: { ...obs, alertsEnabled: prevEnabled, alertWebhookUrl: prevUrl },
      configurable: true,
    });
  }
});
