import { environment } from '../config/environment.js';
import { alertManager, triggerAlertSafely } from './alerts.js';
import { metricsRegistry } from './metrics.js';

const READINESS_TIMEOUT_MS = 3000;

const providerRuntimeState = {
  email: {
    lastOutcome: null,
    consecutiveFailures: 0,
    lastFailureCategory: null,
    lastCheckedAt: null,
    lastLatencyMs: null,
    verified: false,
  },
  sms: {
    lastOutcome: null,
    consecutiveFailures: 0,
    lastFailureCategory: null,
    lastCheckedAt: null,
    lastLatencyMs: null,
    verified: false,
  },
};

let cachedProviderHealth = null;
let cachedProviderHealthExpiresAt = 0;

export function recordProviderOutcome(providerName, { outcome, failureCategory = null, latencyMs = null, verified = null }) {
  const target = providerRuntimeState[providerName];
  if (!target) return;
  target.lastOutcome = outcome;
  target.lastCheckedAt = new Date().toISOString();
  if (Number.isFinite(latencyMs)) target.lastLatencyMs = Math.round(latencyMs * 100) / 100;
  if (verified !== null) target.verified = Boolean(verified);

  if (outcome === 'success' || outcome === 'accepted') {
    target.consecutiveFailures = 0;
    target.lastFailureCategory = null;
  } else {
    target.consecutiveFailures += 1;
    target.lastFailureCategory = failureCategory || outcome || 'provider_error';
    if (target.consecutiveFailures >= environment.observability.providerFailureThreshold) {
      triggerAlertSafely({
        alertName: 'provider_unavailable',
        severity: 'critical',
        metricValue: target.consecutiveFailures,
        threshold: environment.observability.providerFailureThreshold,
        dedupeKey: providerName,
        remediationHint: `Check ${providerName} provider credentials, outbound network connectivity, and recent provider failure logs.`,
        metadata: { provider: providerName, failureCategory: target.lastFailureCategory },
      });
    }
  }
  cachedProviderHealth = null;
  cachedProviderHealthExpiresAt = 0;
}

export function resetHealthState() {
  for (const key of Object.keys(providerRuntimeState)) {
    providerRuntimeState[key] = {
      lastOutcome: null,
      consecutiveFailures: 0,
      lastFailureCategory: null,
      lastCheckedAt: null,
      lastLatencyMs: null,
      verified: false,
    };
  }
  cachedProviderHealth = null;
  cachedProviderHealthExpiresAt = 0;
}

async function withTimeout(promise, timeoutMs, timeoutCode) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error(`Health check timed out after ${timeoutMs}ms.`);
          error.code = timeoutCode;
          reject(error);
        }, timeoutMs);
        timer.unref?.();
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyReadiness({ repository, timeoutMs = READINESS_TIMEOUT_MS } = {}) {
  const startedAt = process.hrtime.bigint();
  const dataStore = {
    type: environment.dataStore,
    status: 'unknown',
    lastCheckMs: 0,
    lastCheckedAt: new Date().toISOString(),
  };

  try {
    const healthy = await withTimeout(
      Promise.resolve(repository?.healthCheck ? repository.healthCheck() : true),
      timeoutMs,
      'DATASTORE_HEALTH_TIMEOUT'
    );
    dataStore.status = healthy === false ? 'unavailable' : 'ok';
  } catch (error) {
    dataStore.status = 'unavailable';
    dataStore.errorCode = error?.code || 'DATASTORE_UNAVAILABLE';
  } finally {
    dataStore.lastCheckMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
  }

  if (dataStore.status !== 'ok') {
    triggerAlertSafely({
      alertName: 'readiness_degradation',
      severity: 'critical',
      metricValue: dataStore.lastCheckMs,
      threshold: timeoutMs,
      dedupeKey: dataStore.type,
      remediationHint: 'Verify DynamoDB table status, AWS credentials, and network connectivity.',
      metadata: { dataStore: dataStore.type, errorCode: dataStore.errorCode || 'UNHEALTHY' },
    });
  }

  return dataStore;
}

function isEmailConfigured() {
  if (!environment.email.enabled) return false;
  const provider = environment.email.provider || environment.smtp.provider || 'ses';
  if (!environment.smtp.from) return false;
  if (provider === 'brevo-api') return Boolean(environment.email.brevoApiKey);
  return Boolean(environment.smtp.host && environment.smtp.user && environment.smtp.pass);
}

function deriveProviderStatus(configured, enabled, runtime) {
  if (!enabled) return 'disabled';
  if (!configured) return 'unavailable';
  if (runtime.consecutiveFailures >= environment.observability.providerFailureThreshold) {
    return 'unavailable';
  }
  if (runtime.consecutiveFailures > 0 || runtime.lastOutcome === 'unconfirmed') {
    return 'degraded';
  }
  if (runtime.verified) return 'verified';
  return 'configured';
}

export async function getProviderStatuses({ forceRefresh = false, verifyEmailFn = null } = {}) {
  const nowMs = Date.now();
  if (!forceRefresh && cachedProviderHealth && nowMs < cachedProviderHealthExpiresAt) {
    return cachedProviderHealth;
  }

  const emailConfigured = isEmailConfigured();
  if (emailConfigured && typeof verifyEmailFn === 'function') {
    try {
      await withTimeout(verifyEmailFn(), 3000, 'EMAIL_VERIFY_TIMEOUT');
    } catch {
      // Outcome is recorded by email-service or runtime state
    }
  }

  const emailStatus = deriveProviderStatus(emailConfigured, environment.email.enabled, providerRuntimeState.email);
  const smsEnabled = Boolean(environment.sms.apiUrl);
  const smsConfigured = environment.sms.enabled;
  const smsStatus = !smsConfigured
    ? 'disabled'
    : deriveProviderStatus(smsConfigured, smsEnabled, providerRuntimeState.sms);

  const s3Configured = Boolean(environment.s3.bucketName);
  const cloudinaryConfigured = Boolean(
    environment.cloudinary.cloudName &&
    environment.cloudinary.apiKey &&
    environment.cloudinary.apiSecret
  );

  const result = {
    email: {
      provider: environment.email.provider,
      enabled: environment.email.enabled,
      configured: emailConfigured,
      status: emailStatus,
      consecutiveFailures: providerRuntimeState.email.consecutiveFailures,
      lastFailureCategory: providerRuntimeState.email.lastFailureCategory,
      lastCheckedAt: providerRuntimeState.email.lastCheckedAt,
      lastLatencyMs: providerRuntimeState.email.lastLatencyMs,
    },
    sms: {
      provider: 'indiahost',
      enabled: smsConfigured,
      configured: smsConfigured,
      status: smsStatus,
      consecutiveFailures: providerRuntimeState.sms.consecutiveFailures,
      lastFailureCategory: providerRuntimeState.sms.lastFailureCategory,
      lastCheckedAt: providerRuntimeState.sms.lastCheckedAt,
      lastLatencyMs: providerRuntimeState.sms.lastLatencyMs,
    },
    s3: {
      configured: s3Configured,
      status: s3Configured ? 'configured' : 'disabled',
    },
    cloudinary: {
      configured: cloudinaryConfigured,
      status: cloudinaryConfigured ? 'configured' : 'disabled',
    },
  };

  cachedProviderHealth = result;
  cachedProviderHealthExpiresAt = nowMs + environment.observability.providerHealthCacheTtlMs;
  return result;
}

export function buildMetricsSummary() {
  const totalRequests = metricsRegistry.getCounterTotal('http_requests_total');
  const fourXxCount = metricsRegistry.getCounterTotal('http_4xx_total');
  const fiveXxCount = metricsRegistry.getCounterTotal('http_5xx_total');
  const httpLatency = metricsRegistry.getHistogramSummary('http_request_duration_ms');
  const errorRate = totalRequests > 0 ? Math.round((fiveXxCount / totalRequests) * 10000) / 10000 : 0;

  const inFlightSeries = metricsRegistry.metrics.get('http_in_flight_requests');
  let inFlightRequests = 0;
  if (inFlightSeries) {
    for (const s of inFlightSeries.series.values()) inFlightRequests += s.value;
  }

  const dynamoOps = metricsRegistry.getCounterTotal('dynamodb_operations_total');
  const dynamoErrors = metricsRegistry.getCounterTotal('dynamodb_operation_errors_total');
  const dynamoThrottles = metricsRegistry.getCounterTotal('dynamodb_throttles_total');
  const dynamoCondFailures = metricsRegistry.getCounterTotal('dynamodb_conditional_failures_total');
  const dynamoLatency = metricsRegistry.getHistogramSummary('dynamodb_operation_duration_ms');

  return {
    runtimeLocal: true,
    note: 'In-process metrics are runtime-local and reset when a serverless or Node.js instance restarts.',
    requestSummary: {
      totalRequests,
      fourXxCount,
      fiveXxCount,
      errorRate,
      inFlightRequests,
      avgLatencyMs: httpLatency.avgMs,
      p50LatencyMs: httpLatency.p50Ms,
      p95LatencyMs: httpLatency.p95Ms,
      p99LatencyMs: httpLatency.p99Ms,
    },
    bookingSummary: {
      created: metricsRegistry.getCounterTotal('bookings_created_total'),
      confirmed: metricsRegistry.getCounterTotal('bookings_confirmed_total'),
      cancelled: metricsRegistry.getCounterTotal('bookings_cancelled_total'),
      expired: metricsRegistry.getCounterTotal('bookings_expired_total'),
      rejected: metricsRegistry.getCounterTotal('bookings_rejected_total'),
      roomUnavailable: metricsRegistry.getCounterTotal('room_unavailable_total'),
    },
    paymentSummary: {
      attempts: metricsRegistry.getCounterTotal('payment_attempts_total'),
      successes: metricsRegistry.getCounterTotal('payment_success_total'),
      failures: metricsRegistry.getCounterTotal('payment_failure_total'),
      retries: metricsRegistry.getCounterTotal('payment_retry_total'),
      holdExpired: metricsRegistry.getCounterTotal('payment_hold_expired_total'),
      refundAttempts: metricsRegistry.getCounterTotal('refund_attempts_total'),
      refundSuccesses: metricsRegistry.getCounterTotal('refund_success_total'),
      refundFailures: metricsRegistry.getCounterTotal('refund_failure_total'),
    },
    otpSummary: {
      requests: metricsRegistry.getCounterTotal('otp_requests_total'),
      verificationSuccesses: metricsRegistry.getCounterTotal('otp_verification_success_total'),
      verificationFailures: metricsRegistry.getCounterTotal('otp_verification_failure_total'),
      expired: metricsRegistry.getCounterTotal('otp_expired_total'),
      rateLimited: metricsRegistry.getCounterTotal('otp_rate_limited_total'),
      deliveryFailures: metricsRegistry.getCounterTotal('otp_delivery_failures_total'),
    },
    dynamodbSummary: {
      operations: dynamoOps,
      errors: dynamoErrors,
      errorRate: dynamoOps > 0 ? Math.round((dynamoErrors / dynamoOps) * 10000) / 10000 : 0,
      throttles: dynamoThrottles,
      conditionalFailures: dynamoCondFailures,
      avgLatencyMs: dynamoLatency.avgMs,
      p95LatencyMs: dynamoLatency.p95Ms,
    },
  };
}

export async function getOperationalHealth({ repository, forceRefresh = false, verifyEmailFn = null } = {}) {
  const [dataStore, providers] = await Promise.all([
    verifyReadiness({ repository }),
    getProviderStatuses({ forceRefresh, verifyEmailFn }),
  ]);

  const metrics = buildMetricsSummary();
  const alerts = alertManager.getStatus();

  let status = 'ok';
  if (dataStore.status !== 'ok') {
    status = 'unavailable';
  } else if (
    providers.email.status === 'unavailable' ||
    providers.email.status === 'degraded' ||
    providers.sms.status === 'unavailable' ||
    providers.sms.status === 'degraded' ||
    metrics.requestSummary.errorRate >= environment.observability.fiveXxRateThreshold
  ) {
    status = 'degraded';
  }

  return {
    status,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    nodeVersion: process.version,
    environment: environment.nodeEnv,
    dataStore,
    providers,
    metrics,
    alerts,
  };
}
