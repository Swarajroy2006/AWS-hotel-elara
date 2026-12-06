import httpClient from './httpClient.js';

export async function getAdminDashboard(params = {}) {
  const response = await httpClient.get('/admin/dashboard', { params });
  return response.data.stats;
}

export async function getAdminRooms() {
  const response = await httpClient.get('/admin/rooms');
  return response.data.rooms;
}

export async function saveAdminRoom(room, roomId) {
  const response = roomId
    ? await httpClient.put(`/admin/rooms/${encodeURIComponent(roomId)}`, room)
    : await httpClient.post('/admin/rooms', room);
  return response.data.room;
}

export async function archiveAdminRoom(roomId) {
  const response = await httpClient.delete(`/admin/rooms/${encodeURIComponent(roomId)}`);
  return response.data.room;
}

export async function setAdminRoomStatus(roomId, status) {
  const response = await httpClient.patch(
    `/admin/rooms/${encodeURIComponent(roomId)}/status`,
    { status }
  );
  return response.data.room;
}

export async function uploadAdminRoomImage(roomId, file) {
  const body = new FormData();
  body.append('image', file);
  const response = await httpClient.post(
    `/admin/rooms/${encodeURIComponent(roomId)}/images`,
    body,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return response.data.room;
}

export async function deleteAdminRoomImage(roomId, key) {
  const response = await httpClient.delete(
    `/admin/rooms/${encodeURIComponent(roomId)}/images`,
    { data: { key } }
  );
  return response.data;
}

export async function getAdminBookings(filters = {}) {
  const response = await httpClient.get('/admin/bookings', { params: filters });
  return response.data.bookings;
}

export async function getAdminBookingsPage(filters = {}) {
  const response = await httpClient.get('/admin/bookings', { params: filters });
  return {
    bookings: response.data.bookings,
    page: response.data.page,
    filters: response.data.filters,
  };
}

export async function getAdminBookingDetail(bookingId) {
  const response = await httpClient.get(`/admin/bookings/${encodeURIComponent(bookingId)}`);
  return response.data.booking;
}

export async function checkInAdminBooking(bookingId, payload = {}) {
  const response = await httpClient.post(
    `/admin/bookings/${encodeURIComponent(bookingId)}/check-in`,
    payload
  );
  return response.data.booking;
}

export async function checkOutAdminBooking(bookingId, payload = {}) {
  const response = await httpClient.post(
    `/admin/bookings/${encodeURIComponent(bookingId)}/check-out`,
    payload
  );
  return response.data.booking;
}

export async function cancelAdminBooking(bookingId, payload = {}) {
  const response = await httpClient.post(
    `/admin/bookings/${encodeURIComponent(bookingId)}/cancel`,
    payload
  );
  return response.data.booking;
}

export async function refundAdminBooking(bookingId, payload) {
  const response = await httpClient.post(
    `/admin/bookings/${encodeURIComponent(bookingId)}/refund`,
    payload
  );
  return response.data.booking;
}

export async function updateAdminBookingStatus(bookingId, status) {
  const response = await httpClient.patch(
    `/admin/bookings/${encodeURIComponent(bookingId)}/status`,
    { status }
  );
  return response.data.booking;
}

export async function getAdminAvailability(params = {}) {
  const response = await httpClient.get('/admin/availability', { params });
  return {
    range: response.data.range,
    rooms: response.data.rooms,
  };
}

export async function getAdminRevenueReport(params = {}) {
  const response = await httpClient.get('/admin/reports/revenue', { params });
  return response.data.report;
}

export async function getAdminGuests(params = {}) {
  const response = await httpClient.get('/admin/guests', { params });
  return {
    guests: response.data.guests,
    page: response.data.page,
  };
}

export async function getAdminGuestDetail(userId) {
  const response = await httpClient.get(`/admin/guests/${encodeURIComponent(userId)}`);
  return response.data.guest;
}

export async function updateAdminGuestStatus(userId, payload) {
  const response = await httpClient.patch(
    `/admin/guests/${encodeURIComponent(userId)}/status`,
    payload
  );
  return response.data.guest;
}

export async function updateAdminUserRole(userId, role) {
  const response = await httpClient.patch(
    `/admin/users/${encodeURIComponent(userId)}/role`,
    { role }
  );
  return response.data.profile;
}

export async function getAdminAuditLogs(params = {}) {
  const response = await httpClient.get('/admin/audit-logs', { params });
  return {
    logs: response.data.logs,
    page: response.data.page,
  };
}

export async function createAdminTestPaymentOrder(amount) {
  const response = await httpClient.post('/admin/test-payments/order', { amount });
  return response.data.checkout;
}

export async function verifyAdminTestPayment(payload) {
  const response = await httpClient.post('/admin/test-payments/verify', payload);
  return response.data.payment;
}

export async function getAdminOperationsHealth(params = {}) {
  const response = await httpClient.get('/admin/operations/health', { params });
  return response.data.health;
}

export async function getAdminOperationsErrors(params = {}) {
  const response = await httpClient.get('/admin/operations/errors', { params });
  return response.data.errors;
}

export async function getAdminFailedPayments(params = {}) {
  const response = await httpClient.get('/admin/operations/failed-payments', { params });
  return response.data.failedPayments;
}
