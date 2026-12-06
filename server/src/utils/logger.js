import { randomUUID } from 'node:crypto';
import { getRequestId } from '../observability/request-context.js';

const SENSITIVE_KEYS = /pass(word)?|secret|token|authorization|cookie|otp|code|phone|email|address|api[-_]?key|private|csrf|indiahost|brevo|smtp|razorpay|signature/i;
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE = /(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{9}(?!\d)/g;
const BEARER = /\bBearer\s+[^\s]+/gi;
const BASIC_AUTH = /\bBasic\s+[A-Za-z0-9+/=]+/gi;
const URL_QUERY = /(https?:\/\/[^\s?#]+)\?[^\s#]*/gi;
const OTP_CONTEXT = /\b(otp|one[- ]time password|verification code)\b[^\d]{0,12}(\d{4,8})\b/gi;
const MAX_DEPTH = 5;

function redactString(value) {
  return value
    .replace(BEARER, 'Bearer [REDACTED]')
    .replace(BASIC_AUTH, 'Basic [REDACTED]')
    .replace(URL_QUERY, '$1?[REDACTED_QUERY]')
    .replace(EMAIL, '[REDACTED_EMAIL]')
    .replace(PHONE, '[REDACTED_PHONE]')
    .replace(OTP_CONTEXT, '$1 [REDACTED_CODE]');
}

export function redact(value, depth = 0) {
  if (typeof value === 'string') return redactString(value);
  if (value === null || value === undefined || typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= MAX_DEPTH) return '[TRUNCATED]';
  if (value instanceof Error) return { name: value.name, message: redactString(value.message), code: value.code };
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => redact(item, depth + 1));
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).slice(0, 100).map(([key, item]) => [
      key,
      SENSITIVE_KEYS.test(key) ? '[REDACTED]' : redact(item, depth + 1),
    ]));
  }
  return String(value);
}

function write(level, event, fields = {}) {
  const activeRequestId = getRequestId();
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'hotel-elara-api',
    environment: process.env.NODE_ENV || 'development',
    event,
    ...(activeRequestId && !fields.requestId ? { requestId: activeRequestId } : {}),
    ...redact(fields),
  };
  const output = JSON.stringify(entry);
  if (level === 'error') console.error(output);
  else if (level === 'warn') console.warn(output);
  else console.info(output);
}

export const logger = Object.freeze({
  info: (event, fields) => write('info', event, fields),
  warn: (event, fields) => write('warn', event, fields),
  error: (event, fields) => write('error', event, fields),
  audit: (event, fields) => write('audit', event, fields),
});

export function requestId(request) {
  const supplied = request.get('x-request-id');
  return supplied && /^[A-Za-z0-9._:-]{1,100}$/.test(supplied) ? supplied : randomUUID();
}

export function errorFields(error) {
  const source = error?.cause || error;
  return {
    errorName: source?.name,
    errorCode: source?.Code || source?.code,
    awsRequestId: source?.$metadata?.requestId,
    message: source?.message,
  };
}
