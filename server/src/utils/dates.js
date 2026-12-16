import { AppError } from './app-error.js';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const HOTEL_TIME_ZONE = 'Asia/Kolkata';

function isValidCalendarDate(year, month, day) {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1 ||
    year > 9999 ||
    month < 1 ||
    month > 12 ||
    day < 1
  ) {
    return false;
  }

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

/** Formats an ISO calendar date for Hotel Elara's DD/MM/YYYY guest-facing convention. */
export function formatDateDDMMYYYY(value) {
  if (typeof value !== 'string') return value;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const [, year, month, day] = match;
  if (!isValidCalendarDate(Number(year), Number(month), Number(day))) return value;
  return `${day}/${month}/${year}`;
}

/** Converts ISO calendar dates embedded in policy text to DD/MM/YYYY. */
export function formatDateTextDDMMYYYY(value) {
  if (typeof value !== 'string') return value;
  return value.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, year, month, day) => (
    formatDateDDMMYYYY(`${year}-${month}-${day}`)
  ));
}

/** Returns the hotel's current calendar date as YYYY-MM-DD. */
export function getHotelTodayISODate(nowMs = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: HOTEL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(nowMs));
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function getNights(checkIn, checkOut) {
  if (
    typeof checkIn !== 'string' ||
    typeof checkOut !== 'string' ||
    !ISO_DATE.test(checkIn) ||
    !ISO_DATE.test(checkOut)
  ) {
    throw new AppError(400, 'Check-in and check-out must be valid calendar dates.', 'INVALID_DATES');
  }

  const start = new Date(`${checkIn}T00:00:00.000Z`);
  const end = new Date(`${checkOut}T00:00:00.000Z`);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    start.toISOString().slice(0, 10) !== checkIn ||
    end.toISOString().slice(0, 10) !== checkOut
  ) {
    throw new AppError(400, 'Check-in and check-out must be valid calendar dates.', 'INVALID_DATES');
  }

  const today = getHotelTodayISODate();
  if (checkIn <= today) {
    throw new AppError(400, 'Check-in must be a future date.', 'CHECK_IN_NOT_FUTURE');
  }
  if (checkOut <= checkIn) {
    throw new AppError(400, 'Check-out must be later than check-in.', 'INVALID_DATE_RANGE');
  }

  const nights = (end.getTime() - start.getTime()) / 86400000;
  if (nights > 98) {
    throw new AppError(400, 'A reservation cannot exceed 98 nights.', 'STAY_TOO_LONG');
  }

  return Array.from({ length: nights }, (_, index) => {
    const night = new Date(start.getTime() + index * 86400000);
    return night.toISOString().slice(0, 10);
  });
}
