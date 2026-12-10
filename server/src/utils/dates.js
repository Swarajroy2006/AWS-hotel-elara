import { AppError } from './app-error.js';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;


/** Formats an ISO calendar date for Hotel Elara's DD/MM/YYYY guest-facing convention. */
export function formatDateDDMMYYYY(value) {
  if (typeof value !== 'string') return value;
  const match = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(value);
  if (!match) return value;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year)
    || date.getUTCMonth() !== Number(month) - 1
    || date.getUTCDate() !== Number(day)
  ) return value;
  return `${day}/${month}/${year}`;
}

/** Converts ISO calendar dates embedded in policy text to DD/MM/YYYY. */
export function formatDateTextDDMMYYYY(value) {
  if (typeof value !== 'string') return value;
  return value.replace(/\\b(\\d{4})-(\\d{2})-(\\d{2})\\b/g, (_, year, month, day) => (
    formatDateDDMMYYYY(`${year}-${month}-${day}`)
  ));
}

export function getNights(checkIn, checkOut) {
  if (
    typeof checkIn !== 'string' ||
    typeof checkOut !== 'string' ||
    !ISO_DATE.test(checkIn) ||
    !ISO_DATE.test(checkOut)
  ) {
    throw new AppError(400, 'Check-in and check-out must use YYYY-MM-DD format.', 'INVALID_DATES');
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

  const today = new Date().toISOString().slice(0, 10);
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
