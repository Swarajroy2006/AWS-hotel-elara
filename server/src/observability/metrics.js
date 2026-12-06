import { environment } from '../config/environment.js';
import { logger } from '../utils/logger.js';
import { MetricRegistry } from './metric-registry.js';

function emitStructuredMetric({ type, name, value, labels }) {
  if (!environment.observability.enabled || !environment.observability.metricsEnabled) return;
  logger.info('metric.recorded', {
    metricType: type,
    metricName: name,
    value,
    labels,
  });
}

export const metricsRegistry = new MetricRegistry({
  onEmit: emitStructuredMetric,
});

function envLabel() {
  return environment.nodeEnv || 'development';
}

export function statusClass(statusCode) {
  const code = Number(statusCode);
  if (code >= 500) return '5xx';
  if (code >= 400) return '4xx';
  if (code >= 300) return '3xx';
  if (code >= 200) return '2xx';
  return '1xx';
}

export function normalizeRoutePattern(request) {
  const base = request.baseUrl || '';
  const routePath = request.route?.path;
  if (routePath !== undefined) {
    const combined = `${base}${routePath === '/' ? '' : routePath}` || '/';
    return combined;
  }
  const rawPath = request.path || '/';
  return rawPath
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, ':id')
    .replace(/\/[A-Za-z0-9_-]{20,}/g, '/:id')
    .replace(/\/\d+/g, '/:id');
}

export function isMetricsEnabled() {
  return environment.observability.enabled && environment.observability.metricsEnabled;
}

export function recordHttpInFlight(delta) {
  if (!isMetricsEnabled()) return;
  metricsRegistry.incGauge('http_in_flight_requests', { environment: envLabel() }, delta);
}

export function recordHttpRequest({ method, route, statusCode, durationMs }) {
  if (!isMetricsEnabled()) return;
  const sClass = statusClass(statusCode);
  const outcome = statusCode >= 500 ? 'server_error' : statusCode >= 400 ? 'client_error' : 'success';
  const labels = {
    method: String(method || 'GET').toUpperCase(),
    route: route || '/',
    status_class: sClass,
    outcome,
    environment: envLabel(),
  };

  metricsRegistry.incCounter('http_requests_total', labels, 1);
  metricsRegistry.observeHistogram('http_request_duration_ms', labels, durationMs);
  metricsRegistry.incCounter('http_responses_by_status_total', {
    ...labels,
    http_status_class: String(statusCode || 500),
  }, 1);

  if (statusCode >= 500) {
    metricsRegistry.incCounter('http_5xx_total', labels, 1);
    metricsRegistry.incCounter('http_request_errors_total', labels, 1);
  } else if (statusCode >= 400) {
    metricsRegistry.incCounter('http_4xx_total', labels, 1);
  }
}

export function recordBookingMetric(name, labels = {}, durationMs = null) {
  if (!isMetricsEnabled()) return;
  const enriched = { environment: envLabel(), ...labels };
  if (durationMs !== null && durationMs !== undefined) {
    metricsRegistry.observeHistogram(name, enriched, durationMs);
  } else {
    metricsRegistry.incCounter(name, enriched, 1);
  }
}

export function recordPaymentMetric(name, labels = {}, durationMs = null) {
  if (!isMetricsEnabled()) return;
  const enriched = { environment: envLabel(), ...labels };
  if (durationMs !== null && durationMs !== undefined) {
    metricsRegistry.observeHistogram(name, enriched, durationMs);
  } else {
    metricsRegistry.incCounter(name, enriched, 1);
  }
}

export function recordOtpMetric(name, labels = {}, durationMs = null) {
  if (!isMetricsEnabled()) return;
  const enriched = { environment: envLabel(), ...labels };
  if (durationMs !== null && durationMs !== undefined) {
    metricsRegistry.observeHistogram(name, enriched, durationMs);
  } else {
    metricsRegistry.incCounter(name, enriched, 1);
  }
}

export function recordDynamoDbMetric(name, labels = {}, value = null, isHistogram = false) {
  if (!isMetricsEnabled()) return;
  const enriched = { environment: envLabel(), ...labels };
  if (isHistogram) {
    metricsRegistry.observeHistogram(name, enriched, value ?? 0);
  } else {
    metricsRegistry.incCounter(name, enriched, value ?? 1);
  }
}

export function getMetricsSnapshot() {
  return metricsRegistry.snapshot();
}

export function resetMetrics() {
  metricsRegistry.reset();
}
