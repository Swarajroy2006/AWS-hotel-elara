import { AppError } from './app-error.js';

export const USD_TO_INR_RATE = 92.98;

export function normalizeRoomPrice(room) {
  if (room.currency === 'INR') return room;
  if (room.currency && room.currency !== 'USD') {
    throw new AppError(500, 'Room currency is not supported.', 'UNSUPPORTED_ROOM_CURRENCY');
  }
  return {
    ...room,
    pricePerNight: Math.round(room.pricePerNight * USD_TO_INR_RATE),
    currency: 'INR',
  };
}

export function formatCurrency(amount, currency = 'INR') {
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}
