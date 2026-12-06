import { environment } from '../config/environment.js';
import { logger, redact } from '../utils/logger.js';
import { getRequestId } from './request-context.js';
import { statusClass } from './metrics.js';

const MAX_GROUPS = 200;
const MAX_REQUEST_ID_SAMPLES = 10;

export class ErrorAggregator {
  constructor({ maxGroups = MAX_GROUPS, maxSamples = MAX_REQUEST_ID_SAMPLES } = {}) {
    this.maxGroups = maxGroups;
    this.maxSamples = maxSamples;
    this.groups = new Map();
  }

  record({
    code = 'INTERNAL_ERROR',
    name = 'Error',
    route = '/',
    method = 'GET',
    operation = 'http',
    statusCode = 500,
    message = '',
    latencyMs = null,
    requestId = null,
    timestamp = new Date().toISOString(),
  }) {
    if (!environment.observability.enabled) return null;

    const safeCode = String(code || 'INTERNAL_ERROR').slice(0, 64);
    const safeName = String(name || 'Error').slice(0, 64);
    const safeRoute = String(route || '/').slice(0, 128);
    const safeMethod = String(method || 'GET').toUpperCase().slice(0, 12);
    const safeOperation = String(operation || 'http').slice(0, 64);
    const sClass = statusClass(statusCode);
    const severity = statusCode >= 500 ? 'critical' : statusCode >= 400 ? 'warning' : 'info';
    const key = `${safeCode}|${safeName}|${safeMethod}|${safeRoute}|${safeOperation}`;

    if (!this.groups.has(key) && this.groups.size >= this.maxGroups) {
      let oldestKey = null;
      let oldestTime = Infinity;
      for (const [k, entry] of this.groups.entries()) {
        const t = Date.parse(entry.lastSeen);
        if (t < oldestTime) {
          oldestTime = t;
          oldestKey = k;
        }
      }
      if (oldestKey) this.groups.delete(oldestKey);
    }

    const safeMsg = typeof message === 'string'
      ? String(redact(message)).slice(0, 240)
      : '';
    const activeRequestId = requestId || getRequestId() || '';

    let entry = this.groups.get(key);
    if (!entry) {
      entry = {
        errorCode: safeCode,
        errorName: safeName,
        route: safeRoute,
        method: safeMethod,
        operation: safeOperation,
        statusClass: sClass,
        severity,
        count: 0,
        firstSeen: timestamp,
        lastSeen: timestamp,
        lastRequestId: activeRequestId,
        recentRequestIds: [],
        lastLatencyMs: null,
        safeMessage: safeMsg,
      };
      this.groups.set(key, entry);
    }

    entry.count += 1;
    entry.lastSeen = timestamp;
    if (safeMsg) entry.safeMessage = safeMsg;
    if (Number.isFinite(latencyMs)) {
      entry.lastLatencyMs = Math.round(latencyMs * 100) / 100;
    }
    if (activeRequestId) {
      entry.lastRequestId = activeRequestId;
      if (!entry.recentRequestIds.includes(activeRequestId)) {
        entry.recentRequestIds.push(activeRequestId);
        if (entry.recentRequestIds.length > this.maxSamples) {
          entry.recentRequestIds.shift();
        }
      }
    }

    logger.warn('error.aggregated', {
      errorCode: entry.errorCode,
      errorName: entry.errorName,
      route: entry.route,
      method: entry.method,
      operation: entry.operation,
      statusClass: entry.statusClass,
      severity: entry.severity,
      count: entry.count,
      requestId: activeRequestId || undefined,
    });

    return entry;
  }

  query({
    windowMinutes = null,
    errorCode = '',
    route = '',
    severity = '',
    limit = 25,
    offset = 0,
  } = {}) {
    const nowMs = Date.now();
    const cutoffMs = Number.isFinite(windowMinutes) && windowMinutes > 0
      ? nowMs - windowMinutes * 60 * 1000
      : null;

    let items = [...this.groups.values()];
    if (cutoffMs !== null) {
      items = items.filter((item) => Date.parse(item.lastSeen) >= cutoffMs);
    }
    if (errorCode) {
      const target = String(errorCode).trim().toUpperCase();
      items = items.filter((item) => item.errorCode.toUpperCase() === target);
    }
    if (route) {
      const target = String(route).trim().toLowerCase();
      items = items.filter((item) => item.route.toLowerCase().includes(target));
    }
    if (severity) {
      const target = String(severity).trim().toLowerCase();
      items = items.filter((item) => item.severity === target);
    }

    items.sort((a, b) => Date.parse(b.lastSeen) - Date.parse(a.lastSeen) || b.count - a.count);

    const safeLimit = Math.min(Math.max(1, Number(limit) || 25), 100);
    const safeOffset = Math.max(0, Number(offset) || 0);
    const paged = items.slice(safeOffset, safeOffset + safeLimit).map((item) => ({
      errorCode: item.errorCode,
      errorName: item.errorName,
      route: item.route,
      method: item.method,
      operation: item.operation,
      statusClass: item.statusClass,
      severity: item.severity,
      count: item.count,
      firstSeen: item.firstSeen,
      lastSeen: item.lastSeen,
      lastRequestId: item.lastRequestId,
      recentRequestIds: [...item.recentRequestIds],
      lastLatencyMs: item.lastLatencyMs,
      safeMessage: item.safeMessage,
    }));

    return {
      totalGroups: items.length,
      limit: safeLimit,
      offset: safeOffset,
      items: paged,
    };
  }

  reset() {
    this.groups.clear();
  }
}

export const errorAggregator = new ErrorAggregator();
