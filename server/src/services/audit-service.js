import { randomUUID } from 'node:crypto';

const SENSITIVE_KEY_PATTERN = /(password|secret|token|otp|csrf|cookie|hash|authorization|signature)/i;

function sanitizeSummary(value, depth = 0) {
  if (value === null || value === undefined || depth > 3) return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeSummary(item, depth + 1));
  }
  if (typeof value === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) continue;
      clean[key] = sanitizeSummary(val, depth + 1);
    }
    return clean;
  }
  if (typeof value === 'string' && value.length > 500) {
    return `${value.slice(0, 500)}…`;
  }
  return value;
}

export async function recordAuditEvent(
  repository,
  {
    actor,
    action,
    entityType,
    entityId,
    beforeSummary = null,
    afterSummary = null,
    reason = '',
    requestId = '',
    ipAddress = '',
    userAgent = '',
    metadata = {},
    createdAt = new Date().toISOString(),
  }
) {
  if (!repository?.appendAuditLog) return null;
  const entry = {
    auditId: randomUUID(),
    actorUserId: actor?.userId || 'SYSTEM',
    actorEmail: actor?.email || '',
    actorRole: actor?.role || 'SYSTEM',
    action,
    entityType,
    entityId,
    beforeSummary: sanitizeSummary(beforeSummary),
    afterSummary: sanitizeSummary(afterSummary),
    reason: typeof reason === 'string' ? reason.trim().slice(0, 500) : '',
    requestId: requestId || '',
    ipAddress: ipAddress || '',
    userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 256) : '',
    metadata: sanitizeSummary(metadata),
    createdAt,
  };
  return repository.appendAuditLog(entry);
}

export function auditContextFromRequest(request) {
  return {
    actor: request.user,
    requestId: request.id || '',
    ipAddress: request.ip || '',
    userAgent: request.get?.('user-agent') || '',
  };
}
