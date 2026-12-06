import httpClient from './httpClient.js';

export async function getAdminDashboard() {
  const response = await httpClient.get('/admin/dashboard');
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

export async function updateAdminBookingStatus(bookingId, status) {
  const response = await httpClient.patch(
    `/admin/bookings/${encodeURIComponent(bookingId)}/status`,
    { status }
  );
  return response.data.booking;
}

export async function createAdminTestPaymentOrder(amount) {
  const response = await httpClient.post('/admin/test-payments/order', { amount });
  return response.data.checkout;
}

export async function verifyAdminTestPayment(payload) {
  const response = await httpClient.post('/admin/test-payments/verify', payload);
  return response.data.payment;
}
