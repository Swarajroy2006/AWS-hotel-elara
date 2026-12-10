/**
 * Formatting helpers for currency, dates, and room metadata.
 */

export function formatCurrency(amount, currency = 'INR') {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return '—';
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

const ISO_DATE_PATTERN = /^(\\d{4})-(\\d{2})-(\\d{2})$/;
const DAY_FIRST_DATE_PATTERN = /^(\\d{2})\\/(\\d{2})\\/(\\d{4})$/;

function isValidDateParts(year, month, day) {
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day;
}

/** Converts a strict DD/MM/YYYY calendar date to the API's ISO date-only value. */
export function parseDateDDMMYYYY(value) {
  if (typeof value !== 'string') return '';
  const match = DAY_FIRST_DATE_PATTERN.exec(value.trim());
  if (!match) return '';
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (!isValidDateParts(year, month, day)) return '';
  return `${match[3]}-${match[2]}-${match[1]}`;
}

/** Formats ISO date-only values without applying a timezone shift. */
export function formatDateDDMMYYYY(value, fallback = '—') {
  if (!value || typeof value !== 'string') return fallback;
  const match = ISO_DATE_PATTERN.exec(value);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (!isValidDateParts(year, month, day)) return fallback;
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(parsed);
}

/** Formats timestamps with DD/MM/YYYY while keeping the time in Hotel Elara's timezone. */
export function formatDateTimeDDMMYYYY(value, fallback = '—') {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(parsed);
}

/** Converts ISO dates embedded in explanatory text to the visible DD/MM/YYYY convention. */
export function formatDateTextDDMMYYYY(value) {
  if (typeof value !== 'string') return value;
  return value.replace(/\\b(\\d{4})-(\\d{2})-(\\d{2})\\b/g, (_, year, month, day) => (
    `${day}/${month}/${year}`
  ));
}

/** Adds calendar days to an ISO date-only value without local-time or DST effects. */
export function addDaysToISODate(value, days) {
  const match = typeof value === 'string' && ISO_DATE_PATTERN.exec(value);
  if (!match || !isValidDateParts(Number(match[1]), Number(match[2]), Number(match[3]))) return '';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + Number(days)));
  return date.toISOString().slice(0, 10);
}

/** Returns the current calendar date in the supplied time zone as YYYY-MM-DD. */
export function getTodayISODate(timeZone = 'Asia/Kolkata') {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function formatGuestCount(count) {
  const value = Number(count) || 1;
  return `${value} ${value === 1 ? 'Guest' : 'Guests'}`;
}

export function calculateNights(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  const start = new Date(checkIn);
  const end = new Date(checkOut);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  const diff = Math.round((end - start) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

export function getDefaultStayDates() {
  const today = new Date();
  const checkIn = new Date(today);
  checkIn.setDate(today.getDate() + 14);
  const checkOut = new Date(checkIn);
  checkOut.setDate(checkIn.getDate() + 3);
  return {
    checkIn: checkIn.toISOString().split('T')[0],
    checkOut: checkOut.toISOString().split('T')[0],
  };
}

