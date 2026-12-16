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

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
const DAY_FIRST_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;
export const HOTEL_TIME_ZONE = 'Asia/Kolkata';

export function isValidCalendarDate(year, month, day) {
  if (
    !Number.isInteger(year)
    || !Number.isInteger(month)
    || !Number.isInteger(day)
    || year < 1
    || year > 9999
    || month < 1
    || month > 12
    || day < 1
  ) return false;

  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [
    31,
    leapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ][month - 1];
  return day <= daysInMonth;
}

function createUtcDate(year, month, day) {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

/** Converts a strict DD/MM/YYYY calendar date to the API's ISO date-only value. */
export function ddmmyyyyToISO(value) {
  if (typeof value !== 'string') return '';
  const match = DAY_FIRST_DATE_PATTERN.exec(value);
  if (!match) return '';
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) return '';
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export const parseDDMMYYYY = ddmmyyyyToISO;
export const parseDateDDMMYYYY = parseDDMMYYYY;

/** Formats strict ISO calendar dates without applying a timezone shift. */
export function isoToDDMMYYYY(value, fallback = '—') {
  if (!value || typeof value !== 'string') return fallback;
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return fallback;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) return fallback;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** Formats ISO dates and timestamps in Hotel Elara's timezone. */
export function formatDateDDMMYYYY(value, fallback = '—') {
  if (!value || typeof value !== 'string') return fallback;
  const dateOnly = isoToDDMMYYYY(value, '');
  if (dateOnly) return dateOnly;
  if (!ISO_TIMESTAMP_PATTERN.test(value)) return fallback;
  const datePart = value.slice(0, 10);
  if (!isoToDDMMYYYY(datePart, '')) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: HOTEL_TIME_ZONE,
  }).format(parsed);
}

/** Formats timestamps with DD/MM/YYYY while keeping the time in Hotel Elara's timezone. */
export function formatDateTimeDDMMYYYY(value, fallback = '—') {
  if (!value) return fallback;
  if (typeof value !== 'string' || !ISO_TIMESTAMP_PATTERN.test(value)) return fallback;
  if (!isoToDDMMYYYY(value.slice(0, 10), '')) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: HOTEL_TIME_ZONE,
  }).format(parsed);
}

/** Formats a timestamp as hotel-local time in 12-hour HH:MM AM/PM style. */
export function formatTimeInHotelTimeZone(value, fallback = '—') {
  if (!value) return fallback;
  const parsed = typeof value === 'string' ? new Date(value) : value;
  if (!(parsed instanceof Date) || Number.isNaN(parsed.getTime())) return fallback;
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: HOTEL_TIME_ZONE,
  }).format(parsed);
}

/** Converts ISO dates embedded in explanatory text to the visible DD/MM/YYYY convention. */
export function formatDateTextDDMMYYYY(value) {
  if (typeof value !== 'string') return value;
  return value.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (dateValue) => (
    isoToDDMMYYYY(dateValue, dateValue)
  ));
}

/** Adds calendar days to an ISO date-only value without local-time or DST effects. */
export function addDaysToISODate(value, days) {
  const match = typeof value === 'string' && ISO_DATE_PATTERN.exec(value);
  if (
    !match
    || !isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))
    || !Number.isSafeInteger(days)
  ) return '';
  const date = createUtcDate(Number(match[1]), Number(match[2]), Number(match[3]));
  date.setUTCDate(date.getUTCDate() + days);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getUTCFullYear();
  if (year < 1 || year > 9999) return '';
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${String(year).padStart(4, '0')}-${month}-${day}`;
}

/** Returns the current calendar date in the supplied time zone as YYYY-MM-DD. */
export function getTodayISODate(timeZone = HOTEL_TIME_ZONE) {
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
  const startIso = ISO_DATE_PATTERN.exec(checkIn);
  const endIso = ISO_DATE_PATTERN.exec(checkOut);
  if (
    !startIso
    || !endIso
    || !isValidCalendarDate(Number(startIso[1]), Number(startIso[2]), Number(startIso[3]))
    || !isValidCalendarDate(Number(endIso[1]), Number(endIso[2]), Number(endIso[3]))
  ) return 0;
  const start = createUtcDate(Number(startIso[1]), Number(startIso[2]), Number(startIso[3]));
  const end = createUtcDate(Number(endIso[1]), Number(endIso[2]), Number(endIso[3]));
  const diff = Math.round((end - start) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

export function getDefaultStayDates() {
  const checkIn = addDaysToISODate(getTodayISODate(), 14);
  return {
    checkIn,
    checkOut: addDaysToISODate(checkIn, 3),
  };
}

