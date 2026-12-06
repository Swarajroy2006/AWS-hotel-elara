import httpClient from './httpClient.js';

export async function getMyBookings() {
  const response = await httpClient.get('/bookings');
  return response.data.bookings;
}

export async function getBooking(bookingId) {
  const response = await httpClient.get(`/bookings/${encodeURIComponent(bookingId)}`);
  return response.data.booking;
}

export async function createBooking(payload) {
  const response = await httpClient.post('/bookings', payload);
  return {
    booking: response.data.booking,
    checkout: response.data.checkout,
  };
}

export async function retryBookingPayment(bookingId) {
  const response = await httpClient.post(
    `/bookings/${encodeURIComponent(bookingId)}/retry-payment`
  );
  return {
    booking: response.data.booking,
    checkout: response.data.checkout,
  };
}

export async function simulateBookingPayment(bookingId, outcome) {
  const response = await httpClient.post(
    `/bookings/${encodeURIComponent(bookingId)}/simulate-payment`,
    { outcome }
  );
  return response.data.booking;
}

export async function cancelBooking(bookingId) {
  const response = await httpClient.post(
    `/bookings/${encodeURIComponent(bookingId)}/cancel`
  );
  return response.data.booking;
}

export async function getRoomAvailability(roomId, params) {
  const response = await httpClient.get(
    `/rooms/${encodeURIComponent(roomId)}/availability`,
    { params }
  );
  return response.data;
}
