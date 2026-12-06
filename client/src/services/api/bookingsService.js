import httpClient from './httpClient.js';

export async function getMyBookings() {
  const response = await httpClient.get('/bookings');
  return response.data.bookings;
}

export async function getBooking(bookingId) {
  const response = await httpClient.get(`/bookings/${encodeURIComponent(bookingId)}`);
  return response.data.booking;
}

export async function quoteBooking(payload) {
  const response = await httpClient.post('/rooms/quote', payload);
  return response.data.quote;
}

export async function createBooking(payload) {
  const response = await httpClient.post('/bookings', payload);
  return {
    booking: response.data.booking,
    checkout: response.data.checkout,
  };
}

export async function modifyBooking(bookingId, payload) {
  const response = await httpClient.patch(
    `/bookings/${encodeURIComponent(bookingId)}`,
    payload
  );
  return response.data.booking;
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

export async function getBookingInvoice(bookingId) {
  const response = await httpClient.get(
    `/bookings/${encodeURIComponent(bookingId)}/invoice`
  );
  return response.data.invoice;
}

export async function resendBookingConfirmation(bookingId) {
  const response = await httpClient.post(
    `/bookings/${encodeURIComponent(bookingId)}/resend-confirmation`
  );
  return response.data.booking;
}

export async function sendBookingReminder(bookingId) {
  const response = await httpClient.post(
    `/bookings/${encodeURIComponent(bookingId)}/send-reminder`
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
