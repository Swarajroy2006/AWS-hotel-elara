import { environment } from '../config/environment.js';
import { logger } from '../utils/logger.js';
import { getRequestId } from './request-context.js';

const MAX_RECENT_ALERTS = 50;
const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_ATTEMPTS = 2;

function sanitizeWebhookHostname(url) {
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return 'invalid-url';
  }
}

export class AlertManager {
  constructor({ fetchImpl = (...args) => globalThis.fetch(...args), now = Date.now } = {}) {
    this.fetchImpl = fetchImpl;
    this.now = now;
    this.cooldowns = new Map();
    this.recentAlerts = [];
  }

  isEnabled() {
    return Boolean(environment.observability.enabled && environment.observability.alertsEnabled);
  }

  async notify({
    alertName,
    severity = 'warning',
    metricValue = null,
    threshold = null,
    remediationHint = '',
    dedupeKey = '',
    requestId = null,
    metadata = {},
  }) {
    if (!environment.observability.enabled) {
      return { delivered: false, reason: 'observability_disabled' };
    }

    const activeRequestId = requestId || getRequestId() || undefined;
    const key = `${alertName}:${dedupeKey || 'global'}`;
    const cooldownMs = environment.observability.alertCooldownSeconds * 1000;
    const currentNow = this.now();
    const lastFiredAt = this.cooldowns.get(key) || 0;

    if (currentNow - lastFiredAt < cooldownMs) {
      return { delivered: false, reason: 'cooldown_active' };
    }

    this.cooldowns.set(key, currentNow);
    const event = {
      alertName,
      severity,
      environment: environment.nodeEnv,
      timestamp: new Date(currentNow).toISOString(),
      metricValue,
      threshold,
      ...(activeRequestId ? { requestId: activeRequestId } : {}),
      remediationHint,
      metadata,
    };

    this.recentAlerts.unshift(event);
    if (this.recentAlerts.length > MAX_RECENT_ALERTS) {
      this.recentAlerts.length = MAX_RECENT_ALERTS;
    }

    logger.warn('alert.triggered', event);

    if (!this.isEnabled() || !environment.observability.alertWebhookUrl) {
      return { delivered: false, reason: this.isEnabled() ? 'no_webhook_configured' : 'alerts_disabled', event };
    }

    const webhookUrl = environment.observability.alertWebhookUrl;
    for (let attempt = 1; attempt <= DEFAULT_MAX_ATTEMPTS; attempt += 1) {
      try {
        const response = await this.fetchImpl(webhookUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(event),
          signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
        });
        if (response?.ok) {
          logger.info('alert.delivery_succeeded', {
            alertName,
            attempt,
            webhookHost: sanitizeWebhookHostname(webhookUrl),
          });
          return { delivered: true, event };
        }
        if (attempt === DEFAULT_MAX_ATTEMPTS) {
          logger.warn('alert.delivery_failed', {
            alertName,
            attempt,
            httpStatus: response?.status ?? null,
            webhookHost: sanitizeWebhookHostname(webhookUrl),
          });
        }
      } catch (error) {
        if (attempt === DEFAULT_MAX_ATTEMPTS) {
          logger.warn('alert.delivery_failed', {
            alertName,
            attempt,
            errorName: error?.name || 'Error',
            errorCode: error?.code || null,
            webhookHost: sanitizeWebhookHostname(webhookUrl),
          });
        }
      }
    }

    return { delivered: false, reason: 'webhook_delivery_failed', event };
  }

  getStatus() {
    const activeCutoff = this.now() - environment.observability.alertCooldownSeconds * 1000;
    const activeAlerts = this.recentAlerts.filter((item) => Date.parse(item.timestamp) >= activeCutoff);
    return {
      enabled: this.isEnabled(),
      webhookConfigured: Boolean(environment.observability.alertWebhookUrl),
      webhookHost: sanitizeWebhookHostname(environment.observability.alertWebhookUrl),
      cooldownSeconds: environment.observability.alertCooldownSeconds,
      thresholds: {
        fiveXxRate: environment.observability.fiveXxRateThreshold,
        latencyMs: environment.observability.latencyMsThreshold,
        failedPayments: environment.observability.failedPaymentThreshold,
        providerFailures: environment.observability.providerFailureThreshold,
        dynamodbThrottles: environment.observability.dynamodbThrottleThreshold,
        otpFailures: environment.observability.otpFailureThreshold,
      },
      activeAlertCount: activeAlerts.length,
      recentAlerts: this.recentAlerts.slice(0, 15),
    };
  }

  reset() {
    this.cooldowns.clear();
    this.recentAlerts = [];
  }
}

export const alertManager = new AlertManager();

export function triggerAlertSafely(payload) {
  Promise.resolve()
    .then(() => alertManager.notify(payload))
    .catch(() => {});
}
