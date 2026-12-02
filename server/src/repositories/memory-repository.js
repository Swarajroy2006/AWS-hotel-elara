import { DEVELOPMENT_ROOMS } from '../data/development-rooms.js';
import { AppError } from '../utils/app-error.js';

export class MemoryRepository {
  constructor({ seedRooms = true } = {}) {
    this.rooms = new Map(
      (seedRooms ? DEVELOPMENT_ROOMS : []).map((room) => [room.roomId, structuredClone(room)])
    );
    this.bookings = new Map();
    this.reservations = new Map();
  }

  async listRooms() {
    return [...this.rooms.values()].map((room) => structuredClone(room));
  }

  async getRoom(roomId) {
    const room = this.rooms.get(roomId);
    return room ? structuredClone(room) : null;
  }

  async saveRoom(room, { create = false, expectedUpdatedAt } = {}) {
    if (create && this.rooms.has(room.roomId)) {
      throw new AppError(409, 'A room with this identifier already exists.', 'ROOM_EXISTS');
    }
    const current = this.rooms.get(room.roomId);
    if (!create && !current) {
      throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
    }
    if (!create && current.updatedAt !== expectedUpdatedAt) {
      throw new AppError(409, 'The room changed. Reload and try again.', 'ROOM_CONFLICT');
    }
    this.rooms.set(room.roomId, structuredClone(room));
    return structuredClone(room);
  }

  async addRoomImage(roomId, image) {
    const room = this.rooms.get(roomId);
    if (!room) throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
    room.images = [...(room.images || []), image];
    return structuredClone(room);
  }

  async removeRoomImage(roomId, key) {
    const room = this.rooms.get(roomId);
    if (!room) throw new AppError(404, 'Room not found.', 'ROOM_NOT_FOUND');
    room.images = (room.images || []).filter((image) => image.key !== key);
    return structuredClone(room);
  }

  async getReservations(roomId, nights) {
    return nights.map((date) => this.reservations.get(`${roomId}#${date}`)).filter(Boolean);
  }

  async createBooking(booking, nights) {
    if (this.rooms.get(booking.roomId)?.status !== 'ACTIVE') {
      throw new AppError(409, 'This room is no longer available for reservation.', 'ROOM_UNAVAILABLE');
    }
    for (const date of nights) {
      const reservationKey = `${booking.roomId}#${date}`;
      const existing = this.reservations.get(reservationKey);
      if (existing?.status === 'ACTIVE') {
        throw new AppError(409, 'The room is no longer available for these dates.', 'ROOM_UNAVAILABLE');
      }
    }

    this.bookings.set(booking.bookingId, structuredClone(booking));
    for (const date of nights) {
      this.reservations.set(`${booking.roomId}#${date}`, {
        bookingId: booking.bookingId,
        status: 'ACTIVE',
      });
    }
    return structuredClone(booking);
  }

  async getBooking(bookingId) {
    const booking = this.bookings.get(bookingId);
    return booking ? structuredClone(booking) : null;
  }

  async listBookings({ userSub, limit = 100 } = {}) {
    return [...this.bookings.values()]
      .filter((booking) => !userSub || booking.userSub === userSub)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((booking) => structuredClone(booking));
  }

  async cancelBooking(bookingId, nights) {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    if (booking.status === 'CANCELLED') return structuredClone(booking);
    if (booking.status !== 'CONFIRMED') {
      throw new AppError(409, 'This booking cannot be cancelled.', 'INVALID_BOOKING_TRANSITION');
    }
    if (booking.checkIn <= new Date().toISOString().slice(0, 10)) {
      throw new AppError(409, 'A stay that has started cannot be cancelled online.', 'CANCELLATION_CLOSED');
    }

    booking.status = 'CANCELLED';
    booking.updatedAt = new Date().toISOString();
    for (const night of nights) {
      const key = `${night.roomId}#${night.date}`;
      const reservation = this.reservations.get(key);
      if (reservation?.bookingId === bookingId) reservation.status = 'RELEASED';
    }
    return structuredClone(booking);
  }

  async setBookingStatus(bookingId, status) {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    if (booking.status === status) return structuredClone(booking);
    if (booking.status !== 'CONFIRMED' || status !== 'COMPLETED') {
      throw new AppError(409, 'This booking status transition is not permitted.', 'INVALID_BOOKING_TRANSITION');
    }
    if (booking.checkOut > new Date().toISOString().slice(0, 10)) {
      throw new AppError(409, 'A booking cannot be completed before check-out.', 'STAY_NOT_COMPLETED');
    }
    booking.status = status;
    booking.updatedAt = new Date().toISOString();
    return structuredClone(booking);
  }
}
