import { randomUUID } from 'node:crypto';
import { environment } from '../config/environment.js';
import { logger } from '../utils/logger.js';
import { metricsRegistry } from '../observability/metrics.js';
import { sendEmailEvent } from './email-service.js';

export const EMAIL_EVENT_TYPES = Object.freeze([
  'BOOKING_CONFIRMED', 'BOOKING_CANCELLED', 'BOOKING_MODIFIED',
  'PAYMENT_CAPTURED', 'PAYMENT_FAILED', 'REFUND_CREATED',
  'PASSWORD_RESET_REQUESTED', 'PASSWORD_CHANGED', 'EMAIL_ADDED', 'EMAIL_UPDATED',
  'MOBILE_NUMBER_ADDED', 'MOBILE_NUMBER_UPDATED', 'PROFILE_UPDATED',
  'SECURITY_SETTINGS_UPDATED', 'LOGIN_SECURITY_ALERT', 'ADMIN_ACCOUNT_CHANGE',
]);

const MAX_ATTEMPTS = 5;
const RETRY_DELAYS_MS = [5_000, 15_000, 60_000, 300_000, 900_000];
const STALE_CLAIM_MS = 10 * 60 * 1000;
function now() { return new Date().toISOString(); }
function metric(name, labels = {}, value = 1) { metricsRegistry.incCounter(name, { environment: environment.nodeEnv, ...labels }, value); }
function safeError(error) { return { code: String(error?.code || error?.providerCategory || 'EMAIL_DELIVERY_FAILED').slice(0, 128), message: String(error?.message || 'Email delivery failed.').slice(0, 512) }; }

export function buildEmailEvent(input, { timestamp = now() } = {}) {
  if (!EMAIL_EVENT_TYPES.includes(input.eventType)) throw new Error(`Unsupported email event type: ${input.eventType}`);
  return {
    eventId: input.eventId || randomUUID(), eventType: input.eventType,
    aggregateType: input.aggregateType || 'ACCOUNT', aggregateId: String(input.aggregateId || input.userId || input.eventId || ''),
    userId: input.userId || null, recipientEmail: input.recipientEmail || null,
    recipientName: input.recipientName || 'Guest', templateKey: input.templateKey || input.eventType.toLowerCase().replaceAll('_', '-'), templateVersion: input.templateVersion || 1,
    payload: input.payload || {}, priority: input.priority || 'NORMAL', status: input.recipientEmail ? 'PENDING' : 'SKIPPED', skipReason: input.recipientEmail ? null : 'EMAIL_NOT_AVAILABLE',
    attempts: 0, availableAt: timestamp, lockedAt: null, lockedBy: null, idempotencyKey: input.idempotencyKey || `${input.eventType}:${input.aggregateId || input.userId || 'unknown'}`,
    provider: environment.email.provider, providerMessageId: null, lastErrorCode: null, lastErrorMessage: null, createdAt: timestamp, updatedAt: timestamp, sentAt: null, failedAt: null, ttl: null,
  };
}
export async function enqueueEmailEvent(repository, input) {
  const event = buildEmailEvent(input); const result = await repository.putEmailEvent(event);
  if (result.duplicate) { metric('email_duplicate_suppressed_total', { event_type: event.eventType }); logger.info('email.duplicate_suppressed', { eventId: result.event?.eventId, eventType: event.eventType }); return result.event; }
  metric(event.status === 'SKIPPED' ? 'email_events_skipped_total' : 'email_events_created_total', { event_type: event.eventType });
  logger.info(event.status === 'SKIPPED' ? 'email.event_skipped' : 'email.event_created', { eventId: event.eventId, eventType: event.eventType, reason: event.skipReason || undefined });
  return event;
}
export const enqueueEmailEventOnce = enqueueEmailEvent;
export async function getPendingEmailEvents(repository, { limit = 10, nowIso = now() } = {}) { return repository.listEmailEvents({ statuses: ['PENDING', 'RETRYING'], availableBefore: nowIso, limit }); }
export async function claimEmailEvent(repository, event, { workerId = `email-worker-${process.pid}` } = {}) { return repository.claimEmailEvent(event.eventId, workerId, now()); }
export async function markEmailSent(repository, eventId, result = {}) { const timestamp = now(); return repository.updateEmailEvent(eventId, { status: 'SENT', sentAt: timestamp, updatedAt: timestamp, lockedAt: null, lockedBy: null, providerMessageId: result.messageId || result.providerMessageId || null }); }
export async function markEmailRetry(repository, eventId, error, attempts) { const failure = safeError(error); const nextAttempt = Math.max(1, Number(attempts) || 1); const delay = RETRY_DELAYS_MS[Math.min(nextAttempt - 1, RETRY_DELAYS_MS.length - 1)] + Math.floor(Math.random() * 1000); const availableAt = new Date(Date.now() + delay).toISOString(); metric(nextAttempt >= MAX_ATTEMPTS ? 'email_send_failures_total' : 'email_send_retry_total'); return repository.updateEmailEvent(eventId, { status: nextAttempt >= MAX_ATTEMPTS ? 'FAILED' : 'RETRYING', attempts: nextAttempt, availableAt, lastErrorCode: failure.code, lastErrorMessage: failure.message, failedAt: nextAttempt >= MAX_ATTEMPTS ? now() : null, lockedAt: null, lockedBy: null, updatedAt: now() }); }
export const markEmailFailed = markEmailRetry;
export async function markEmailSkipped(repository, eventId, reason = 'EMAIL_NOT_AVAILABLE') { metric('email_events_skipped_total'); return repository.updateEmailEvent(eventId, { status: 'SKIPPED', skipReason: reason, updatedAt: now(), lockedAt: null, lockedBy: null }); }
export async function releaseStaleEmailClaims(repository, { before = new Date(Date.now() - STALE_CLAIM_MS).toISOString() } = {}) { return repository.releaseStaleEmailClaims(before); }
export const getEmailEventStatus = (repository, eventId) => repository.getEmailEvent(eventId);
const isPermanent = (error) => ['EMAIL_RECIPIENT_REQUIRED', 'EMAIL_CONFIGURATION_ERROR', 'EMAIL_PROVIDER_MISMATCH', 'EMAIL_DELIVERY_DISABLED', 'SMTP_AUTHENTICATION_FAILED', 'INVALID_EMAIL_EVENT'].includes(error?.code);
export async function dispatchPendingEmailEvents(repository, { limit = 10, concurrency = 2, workerId } = {}) {
  await releaseStaleEmailClaims(repository); const candidates = await getPendingEmailEvents(repository, { limit: Math.max(limit, concurrency) }); let cursor = 0;
  const worker = async () => { while (cursor < candidates.length) { const event = candidates[cursor++]; const claimed = await claimEmailEvent(repository, event, { workerId }); if (!claimed) continue; metric('email_worker_processing_total', { event_type: claimed.eventType }); logger.info('email.processing_started', { eventId: claimed.eventId, eventType: claimed.eventType }); try { if (!claimed.recipientEmail) { await markEmailSkipped(repository, claimed.eventId); continue; } const result = await sendEmailEvent(claimed); await markEmailSent(repository, claimed.eventId, result); metric('email_send_success_total', { event_type: claimed.eventType }); logger.info('email.sent', { eventId: claimed.eventId, eventType: claimed.eventType, providerMessageId: result?.messageId || null }); } catch (error) { metric('email_send_failures_total', { event_type: claimed.eventType }); await markEmailRetry(repository, claimed.eventId, error, (claimed.attempts || 0) + 1); if (isPermanent(error)) await repository.updateEmailEvent(claimed.eventId, { status: 'FAILED', failedAt: now(), updatedAt: now() }); logger.warn('email.failed', { eventId: claimed.eventId, eventType: claimed.eventType, ...safeError(error) }); } } };
  await Promise.all(Array.from({ length: Math.min(Math.max(concurrency, 1), 5) }, () => worker())); return { processed: candidates.length };
}
export { MAX_ATTEMPTS, RETRY_DELAYS_MS, STALE_CLAIM_MS };
