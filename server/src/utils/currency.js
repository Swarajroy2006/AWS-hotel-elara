import { AppError } from './app-error.js';

export function normalizeRoomPrice(room) {
  if (room.currency === 'INR') return room;
  throw new AppError(
    500,
    'This room must have an explicit INR price before it can be displayed or booked.',
    'UNSUPPORTED_ROOM_CURRENCY'
  );
}

export function formatCurrency(amount, currency = 'INR') {
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}
