import { DEVELOPMENT_ROOMS } from '../data/development-rooms.js';
import { ALL_DEVELOPMENT_CONTENT } from '../data/development-content.js';
import { CONTENT_TYPES } from '../validators/content-schemas.js';
import { AppError } from '../utils/app-error.js';
import {
  compareAdminBookings,
  matchesAdminBookingFilters,
} from '../utils/admin-booking-query.js';
import { decodeCursor, encodeCursor } from '../utils/pagination.js';
import { createTimelineEvent, getBookingRoomNights } from '../services/booking-domain.js';
import { getHotelTodayISODate } from '../utils/dates.js';

function normalizeRoomNightsInput(booking, nightsOrRoomNights = []) {
  return nightsOrRoomNights.map((item) =>
    typeof item === 'string' ? { roomId: booking.roomId, date: item } : item
  );
}

export class MemoryRepository {
  constructor({ seedRooms = true, seedContent = true } = {}) {
    this.rooms = new Map(
      (seedRooms ? DEVELOPMENT_ROOMS : []).map((room) => [room.roomId, structuredClone(room)])
    );
    this.content = new Map();
    this.contentSlugs = new Map();
    this.contentAssets = new Map();
    if (seedContent) {
      for (const item of ALL_DEVELOPMENT_CONTENT) {
        const key = `${item.contentType}#${item.contentId}`;
        this.content.set(key, structuredClone(item));
        this.contentSlugs.set(`${item.contentType}#${item.slug}`, item.contentId);
        if (item.imageAsset?.assetId) {
          this.contentAssets.set(item.imageAsset.assetId, structuredClone(item.imageAsset));
        }
        if (item.heroImageAsset?.assetId) {
          this.contentAssets.set(item.heroImageAsset.assetId, structuredClone(item.heroImageAsset));
        }
        if (item.aboutImageAsset?.assetId) {
          this.contentAssets.set(item.aboutImageAsset.assetId, structuredClone(item.aboutImageAsset));
        }
        for (const sec of item.secondaryImageAssets || []) {
          if (sec?.assetId) this.contentAssets.set(sec.assetId, structuredClone(sec));
        }
      }
    }
    this.bookings = new Map();
    this.reservations = new Map();
    this.webhookEvents = new Map();
    this.users = new Map();
    this.emailOwners = new Map();
    this.phoneOwners = new Map();
    this.otpChallenges = new Map();
    this.testOtpChallenges = new Map();
    this.sessions = new Map();
    this.auditLogs = [];
    this.emailEvents = new Map();
    this.emailEventByIdempotency = new Map();
    this.adminBootstrapClaimed = false;
  }

  async healthCheck() {
    return true;
  }

  async putEmailEvent(event) {
    const existingId = this.emailEventByIdempotency.get(event.idempotencyKey);
    if (existingId) return { duplicate: true, event: structuredClone(this.emailEvents.get(existingId)) };
    this.emailEvents.set(event.eventId, structuredClone(event));
    this.emailEventByIdempotency.set(event.idempotencyKey, event.eventId);
    return { duplicate: false, event: structuredClone(event) };
  }
  async getEmailEvent(eventId) { return structuredClone(this.emailEvents.get(eventId) || null); }
  async listEmailEvents({ statuses = [], availableBefore, limit = 10 } = {}) { return [...this.emailEvents.values()].filter((event) => statuses.includes(event.status) && (!availableBefore || event.availableAt <= availableBefore)).sort((a, b) => a.availableAt.localeCompare(b.availableAt)).slice(0, limit).map((event) => structuredClone(event)); }
  async claimEmailEvent(eventId, workerId, lockedAt) { const event = this.emailEvents.get(eventId); if (!event || !['PENDING', 'RETRYING'].includes(event.status)) return null; event.status = 'PROCESSING'; event.lockedBy = workerId; event.lockedAt = lockedAt; event.updatedAt = lockedAt; return structuredClone(event); }
  async updateEmailEvent(eventId, updates) { const event = this.emailEvents.get(eventId); if (!event) throw new AppError(404, 'Email event not found.', 'EMAIL_EVENT_NOT_FOUND'); Object.assign(event, structuredClone(updates)); return structuredClone(event); }
  async releaseStaleEmailClaims(before) { let released = 0; for (const event of this.emailEvents.values()) { if (event.status === 'PROCESSING' && event.lockedAt && event.lockedAt < before) { event.status = 'RETRYING'; event.lockedAt = null; event.lockedBy = null; event.availableAt = new Date().toISOString(); released += 1; } } return released; }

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
    return nights
      .map((date) => {
        const res = this.reservations.get(`${roomId}#${date}`);
        return res ? { ...structuredClone(res), date } : null;
      })
      .filter(Boolean);
  }

  async cleanupExpiredHolds(roomIdOrRooms, nights, nowEpoch = Math.floor(Date.now() / 1000)) {
    const roomIds = Array.isArray(roomIdOrRooms) ? roomIdOrRooms : [roomIdOrRooms];
    const expiredBookingIds = new Set();
    for (const roomId of roomIds) {
      if (!roomId) continue;
      for (const date of nights) {
        const reservation = this.reservations.get(`${roomId}#${date}`);
        if (reservation?.status === 'HELD' && reservation.holdExpiresAtEpoch <= nowEpoch) {
          expiredBookingIds.add(reservation.bookingId);
        }
      }
    }

    for (const bookingId of expiredBookingIds) {
      const booking = this.bookings.get(bookingId);
      if (booking?.status === 'PENDING_PAYMENT' && booking.holdExpiresAtEpoch <= nowEpoch) {
        booking.status = 'EXPIRED';
        booking.paymentStatus = 'EXPIRED';
        booking.updatedAt = new Date(nowEpoch * 1000).toISOString();
        booking.timeline = [
          ...(Array.isArray(booking.timeline) ? booking.timeline : []),
          createTimelineEvent({
            type: 'BOOKING_EXPIRED',
            label: 'Payment hold expired',
            description: 'The room hold expired before demo payment was completed.',
            actorType: 'SYSTEM',
            timestamp: booking.updatedAt,
          }),
        ];
        for (const night of getBookingRoomNights(booking)) {
          const reservation = this.reservations.get(`${night.roomId}#${night.date}`);
          if (reservation?.bookingId === bookingId && reservation.status === 'HELD') {
            reservation.status = 'RELEASED';
            reservation.updatedAt = booking.updatedAt;
            delete reservation.holdExpiresAtEpoch;
            delete reservation.ttl;
          }
        }
      } else if (!booking) {
        for (const roomId of roomIds) {
          for (const date of nights) {
            const reservation = this.reservations.get(`${roomId}#${date}`);
            if (
              reservation?.bookingId === bookingId &&
              reservation.status === 'HELD' &&
              reservation.holdExpiresAtEpoch <= nowEpoch
            ) {
              reservation.status = 'RELEASED';
              reservation.updatedAt = new Date(nowEpoch * 1000).toISOString();
              delete reservation.holdExpiresAtEpoch;
              delete reservation.ttl;
            }
          }
        }
      }
    }
  }

  async createPendingBooking(booking, nightsOrRoomNights, nowEpoch = Math.floor(Date.now() / 1000)) {
    const roomNights = normalizeRoomNightsInput(booking, nightsOrRoomNights);
    const roomIds = [...new Set(roomNights.map((night) => night.roomId))];
    for (const roomId of roomIds) {
      if (this.rooms.get(roomId)?.status !== 'ACTIVE') {
        throw new AppError(409, 'This room is no longer available for reservation.', 'ROOM_UNAVAILABLE');
      }
    }
    for (const night of roomNights) {
      const reservationKey = `${night.roomId}#${night.date}`;
      const existing = this.reservations.get(reservationKey);
      if (
        existing?.status === 'ACTIVE' ||
        (existing?.status === 'HELD' && existing.holdExpiresAtEpoch > nowEpoch)
      ) {
        throw new AppError(409, 'The room is no longer available for these dates.', 'ROOM_UNAVAILABLE');
      }
    }

    this.bookings.set(booking.bookingId, structuredClone(booking));
    for (const night of roomNights) {
      this.reservations.set(`${night.roomId}#${night.date}`, {
        bookingId: booking.bookingId,
        status: 'HELD',
        holdExpiresAtEpoch: booking.holdExpiresAtEpoch,
        updatedAt: booking.createdAt,
      });
    }
    return structuredClone(booking);
  }

  async updatePaymentAttempt(bookingId, attemptId, nowEpoch, expectedAttemptId, { timelineEvent } = {}) {
    const booking = this.bookings.get(bookingId);
    if (
      !booking ||
      booking.status !== 'PENDING_PAYMENT' ||
      booking.holdExpiresAtEpoch <= nowEpoch
    ) {
      throw new AppError(409, 'The payment hold is no longer active.', 'PAYMENT_HOLD_EXPIRED');
    }
    if (booking.paymentAttemptId !== expectedAttemptId) return structuredClone(booking);
    booking.paymentAttemptId = attemptId;
    booking.paymentAttemptIds = [...(booking.paymentAttemptIds || []), attemptId];
    booking.paymentStatus = 'CREATED';
    booking.updatedAt = new Date(nowEpoch * 1000).toISOString();
    if (timelineEvent) {
      booking.timeline = [...(Array.isArray(booking.timeline) ? booking.timeline : []), structuredClone(timelineEvent)];
    }
    delete booking.paymentId;
    delete booking.paymentFailureCode;
    delete booking.simulatedAt;
    delete booking.razorpayOrderId;
    delete booking.razorpayOrderIds;
    delete booking.razorpayPaymentId;
    delete booking.paymentCapturedAt;
    return structuredClone(booking);
  }

  async findBookingByOrderId(orderId) {
    const booking = [...this.bookings.values()].find((item) =>
      item.razorpayOrderId === orderId || item.razorpayOrderIds?.includes(orderId)
    );
    return booking ? structuredClone(booking) : null;
  }

  async updatePaymentOrder(bookingId, orderId, nowEpoch, expectedOrderId) {
    const booking = this.bookings.get(bookingId);
    if (
      !booking ||
      booking.status !== 'PENDING_PAYMENT' ||
      booking.holdExpiresAtEpoch <= nowEpoch
    ) {
      throw new AppError(409, 'The payment hold is no longer active.', 'PAYMENT_HOLD_EXPIRED');
    }
    if (booking.razorpayOrderId !== expectedOrderId) return structuredClone(booking);
    booking.razorpayOrderId = orderId;
    booking.razorpayOrderIds = [...(booking.razorpayOrderIds || []), orderId];
    booking.paymentStatus = 'CREATED';
    booking.updatedAt = new Date(nowEpoch * 1000).toISOString();
    return structuredClone(booking);
  }

  async confirmPendingBooking(
    bookingId,
    {
      attemptId,
      orderId,
      paymentId,
      nowEpoch,
      simulatedAt,
      capturedAt,
      timelineEvent,
      invoiceId,
      confirmationEmailStatus,
    }
  ) {
    const isRazorpay = Boolean(orderId || paymentId);
    const booking = this.bookings.get(bookingId);
    if (isRazorpay) {
      if (booking?.status === 'CONFIRMED' && booking.razorpayPaymentId === paymentId) {
        return { booking: structuredClone(booking), transitioned: false };
      }
      if (
        !booking ||
        booking.status !== 'PENDING_PAYMENT' ||
        booking.razorpayOrderId !== orderId ||
        booking.holdExpiresAtEpoch <= nowEpoch
      ) {
        throw new AppError(409, 'The booking is no longer eligible for payment confirmation.', 'BOOKING_CONFLICT');
      }
    } else {
      if (booking?.status === 'CONFIRMED' && (!attemptId || booking.paymentAttemptId === attemptId)) {
        return { booking: structuredClone(booking), transitioned: false };
      }
      if (
        !booking ||
        booking.status !== 'PENDING_PAYMENT' ||
        (attemptId && booking.paymentAttemptId !== attemptId) ||
        booking.holdExpiresAtEpoch <= nowEpoch
      ) {
        throw new AppError(409, 'The booking is no longer eligible for payment confirmation.', 'BOOKING_CONFLICT');
      }
    }

    const roomNights = getBookingRoomNights(booking);
    for (const night of roomNights) {
      const reservation = this.reservations.get(`${night.roomId}#${night.date}`);
      if (
        reservation?.bookingId !== bookingId ||
        reservation.status !== 'HELD' ||
        reservation.holdExpiresAtEpoch <= nowEpoch
      ) {
        throw new AppError(409, 'The room hold is no longer active.', 'BOOKING_CONFLICT');
      }
    }

    const effectiveTimestamp = capturedAt || simulatedAt || new Date(nowEpoch * 1000).toISOString();
    booking.status = 'CONFIRMED';
    booking.amountPaidMinorUnits = Number(booking.paymentAmount || 0);
    booking.amountDueMinorUnits = 0;
    if (isRazorpay) {
      booking.paymentStatus = 'CAPTURED';
      booking.razorpayPaymentId = paymentId;
      booking.razorpayTransactionId = paymentId;
      booking.paymentCapturedAt = effectiveTimestamp;
    } else {
      booking.paymentStatus = 'SIMULATED';
      booking.simulatedAt = effectiveTimestamp;
    }
    booking.updatedAt = effectiveTimestamp;
    if (invoiceId) booking.invoiceId = invoiceId;
    if (confirmationEmailStatus) booking.confirmationEmailStatus = confirmationEmailStatus;
    if (timelineEvent) {
      booking.timeline = [...(Array.isArray(booking.timeline) ? booking.timeline : []), structuredClone(timelineEvent)];
    }
    for (const night of roomNights) {
      const reservation = this.reservations.get(`${night.roomId}#${night.date}`);
      reservation.status = 'ACTIVE';
      reservation.updatedAt = effectiveTimestamp;
      delete reservation.holdExpiresAtEpoch;
      delete reservation.ttl;
    }
    return { booking: structuredClone(booking), transitioned: true };
  }

  async expirePendingBooking(bookingId, nowEpoch) {
    const booking = this.bookings.get(bookingId);
    if (booking?.status === 'EXPIRED') return false;
    if (
      !booking ||
      booking.status !== 'PENDING_PAYMENT' ||
      booking.holdExpiresAtEpoch > nowEpoch
    ) {
      return false;
    }
    booking.status = 'EXPIRED';
    booking.paymentStatus = 'EXPIRED';
    booking.updatedAt = new Date(nowEpoch * 1000).toISOString();
    booking.timeline = [
      ...(Array.isArray(booking.timeline) ? booking.timeline : []),
      createTimelineEvent({
        type: 'BOOKING_EXPIRED',
        label: 'Payment hold expired',
        description: 'The room hold expired before demo payment was completed.',
        actorType: 'SYSTEM',
        timestamp: booking.updatedAt,
      }),
    ];
    for (const night of getBookingRoomNights(booking)) {
      const reservation = this.reservations.get(`${night.roomId}#${night.date}`);
      if (reservation?.bookingId === bookingId && reservation.status === 'HELD') {
        reservation.status = 'RELEASED';
        reservation.updatedAt = booking.updatedAt;
        delete reservation.holdExpiresAtEpoch;
        delete reservation.ttl;
      }
    }
    return true;
  }

  async markPaymentFailed(bookingId, { attemptId, orderId, paymentId, failureCode, nowEpoch, timelineEvent }) {
    const isRazorpay = Boolean(orderId || paymentId);
    const booking = this.bookings.get(bookingId);
    if (booking?.status === 'PENDING_PAYMENT' && booking.paymentStatus === 'FAILED') {
      return structuredClone(booking);
    }
    if (
      !booking ||
      booking.status !== 'PENDING_PAYMENT' ||
      (isRazorpay ? booking.razorpayOrderId !== orderId : attemptId && booking.paymentAttemptId !== attemptId) ||
      booking.holdExpiresAtEpoch <= nowEpoch ||
      booking.paymentStatus === 'CAPTURED' ||
      booking.paymentStatus === 'SIMULATED'
    ) {
      throw new AppError(409, 'The payment failure does not match an active booking.', 'BOOKING_CONFLICT');
    }
    booking.paymentStatus = 'FAILED';
    if (paymentId) {
      booking.razorpayPaymentId = paymentId;
      booking.razorpayTransactionId = paymentId;
    }
    booking.paymentFailureCode = failureCode || 'PAYMENT_FAILED';
    booking.updatedAt = new Date(nowEpoch * 1000).toISOString();
    if (timelineEvent) {
      booking.timeline = [...(Array.isArray(booking.timeline) ? booking.timeline : []), structuredClone(timelineEvent)];
    }
    return structuredClone(booking);
  }

  async recordLatePaymentCapture(bookingId, { orderId, paymentId, capturedAt }) {
    const booking = this.bookings.get(bookingId);
    if (!booking || booking.razorpayOrderId !== orderId) return false;
    if (booking.paymentStatus === 'CAPTURED' && booking.razorpayPaymentId === paymentId) return true;
    if (!['EXPIRED', 'CANCELLED'].includes(booking.status)) return false;
    booking.paymentStatus = 'CAPTURED';
    booking.razorpayPaymentId = paymentId;
    booking.razorpayTransactionId = paymentId;
    booking.paymentCapturedAt = capturedAt;
    booking.updatedAt = capturedAt;
    return true;
  }

  async hasWebhookEvent(eventId) {
    return this.webhookEvents.has(eventId);
  }

  async recordWebhookEvent(eventId, details) {
    if (this.webhookEvents.has(eventId)) return false;
    this.webhookEvents.set(eventId, structuredClone(details));
    return true;
  }

  async getBooking(bookingId) {
    const booking = this.bookings.get(bookingId);
    return booking ? structuredClone(booking) : null;
  }

  async listBookings({ userId, userSub, limit = 100 } = {}) {
    const ownerId = userId || userSub;
    return [...this.bookings.values()]
      .filter((booking) => !ownerId || (booking.userId || booking.userSub) === ownerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((booking) => structuredClone(booking));
  }

  async listAdminBookings({
    filters = {},
    sortBy = 'createdAt',
    sortDirection = 'desc',
    limit = 25,
    cursor,
  } = {}) {
    const decoded = cursor ? decodeCursor(cursor) : null;
    if (decoded && (decoded.sortBy !== sortBy || decoded.sortDirection !== sortDirection)) {
      throw new AppError(400, 'Pagination cursor does not match the current sort.', 'PAGINATION_CURSOR_INVALID');
    }
    const offset = decoded?.offset ?? 0;
    if (!Number.isInteger(offset) || offset < 0) {
      throw new AppError(400, 'Invalid pagination cursor.', 'PAGINATION_CURSOR_INVALID');
    }
    const matching = [...this.bookings.values()]
      .filter((booking) => matchesAdminBookingFilters(booking, filters))
      .sort((a, b) => compareAdminBookings(a, b, sortBy, sortDirection));
    const slice = matching.slice(offset, offset + limit).map((booking) => structuredClone(booking));
    const hasNextPage = offset + limit < matching.length;
    const nextCursor = hasNextPage
      ? encodeCursor({ offset: offset + limit, sortBy, sortDirection })
      : null;
    return {
      bookings: slice,
      page: {
        limit,
        hasNextPage,
        nextCursor,
        sortBy,
        sortDirection,
      },
    };
  }

  async listBookingsWindow({ maxItems = 1000 } = {}) {
    return [...this.bookings.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, maxItems)
      .map((booking) => structuredClone(booking));
  }

  async appendAuditLog(entry) {
    this.auditLogs.push(structuredClone(entry));
    return structuredClone(entry);
  }

  async listAuditLogs({ entityType, entityId, actorUserId, action, from, to, limit = 50, cursor } = {}) {
    const decoded = cursor ? decodeCursor(cursor) : null;
    const offset = decoded?.offset ?? 0;
    if (!Number.isInteger(offset) || offset < 0) {
      throw new AppError(400, 'Invalid pagination cursor.', 'PAGINATION_CURSOR_INVALID');
    }
    const matching = this.auditLogs
      .filter((entry) => {
        if (entityType && entry.entityType !== entityType) return false;
        if (entityId && entry.entityId !== entityId) return false;
        if (actorUserId && entry.actorUserId !== actorUserId) return false;
        if (action && entry.action !== action) return false;
        const createdDate = typeof entry.createdAt === 'string' ? entry.createdAt.slice(0, 10) : '';
        if (from && createdDate < from) return false;
        if (to && createdDate > to) return false;
        return true;
      })
      .sort((a, b) => {
        const cmp = String(b.createdAt).localeCompare(String(a.createdAt));
        return cmp !== 0 ? cmp : String(b.auditId).localeCompare(String(a.auditId));
      });
    const logs = matching.slice(offset, offset + limit).map((entry) => structuredClone(entry));
    const hasNextPage = offset + limit < matching.length;
    const nextCursor = hasNextPage ? encodeCursor({ offset: offset + limit }) : null;
    return {
      logs,
      page: {
        limit,
        hasNextPage,
        nextCursor,
      },
    };
  }

  async createUser(user) {
    if (this.users.has(user.userId)) {
      throw new AppError(409, 'An account with this identifier already exists.', 'USER_ALREADY_REGISTERED');
    }
    if (user.normalizedEmail && this.emailOwners.has(user.normalizedEmail)) {
      throw new AppError(409, 'An account already uses this email address.', 'EMAIL_ALREADY_REGISTERED');
    }
    if (user.normalizedPhoneNumber && this.phoneOwners.has(user.normalizedPhoneNumber)) {
      throw new AppError(409, 'An account already uses this phone number.', 'PHONE_ALREADY_REGISTERED');
    }
    this.users.set(user.userId, structuredClone(user));
    if (user.normalizedEmail) this.emailOwners.set(user.normalizedEmail, user.userId);
    if (user.normalizedPhoneNumber) {
      this.phoneOwners.set(user.normalizedPhoneNumber, user.userId);
    }
    return structuredClone(user);
  }

  async getUserById(userId) {
    const user = this.users.get(userId);
    return user ? structuredClone(user) : null;
  }

  async getUserByEmail(normalizedEmail) {
    const userId = this.emailOwners.get(normalizedEmail);
    return userId ? this.getUserById(userId) : null;
  }

  async getUserByPhone(normalizedPhoneNumber) {
    const userId = this.phoneOwners.get(normalizedPhoneNumber);
    return userId ? this.getUserById(userId) : null;
  }

  async updateUser(userId, updates, { incrementAuthVersion = false } = {}) {
    const user = this.users.get(userId);
    if (!user) throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
    Object.assign(user, structuredClone(updates));
    if (incrementAuthVersion) user.authVersion = (user.authVersion || 0) + 1;
    return structuredClone(user);
  }

  async createOtpChallenge(challenge, cooldownCutoffEpoch) {
    const key = `${challenge.userId}#${challenge.purpose}#${challenge.channel}`;
    const previous = this.otpChallenges.get(key);
    if (previous && previous.issuedAtEpoch > cooldownCutoffEpoch && previous.expiresAtEpoch > challenge.issuedAtEpoch) {
      throw new AppError(429, 'Please wait before requesting another verification code.', 'OTP_RESEND_COOLDOWN');
    }
    this.otpChallenges.set(key, structuredClone(challenge));
  }

  async discardOtpChallenge({ userId, purpose, channel, challengeId }) {
    const key = `${userId}#${purpose}#${channel}`;
    if (this.otpChallenges.get(key)?.challengeId === challengeId) {
      this.otpChallenges.delete(key);
    }
  }

  async recordOtpDeliveryReference({ userId, purpose, channel, challengeId, reference }) {
    const challenge = this.otpChallenges.get(`${userId}#${purpose}#${channel}`);
    if (!challenge || challenge.challengeId !== challengeId || challenge.consumedAt) {
      throw new AppError(409, 'The verification challenge is no longer available.', 'OTP_INVALID');
    }
    challenge.providerReference = String(reference).slice(0, 256);
  }

  async getOtpChallenge(userId, purpose, channel) {
    const challenge = this.otpChallenges.get(`${userId}#${purpose}#${channel}`);
    return challenge ? structuredClone(challenge) : null;
  }

  async incrementOtpAttempts({ userId, purpose, channel, challengeId, nowEpoch, maxAttempts }) {
    const key = `${userId}#${purpose}#${channel}`;
    const challenge = this.otpChallenges.get(key);
    if (
      !challenge ||
      challenge.challengeId !== challengeId ||
      challenge.expiresAtEpoch <= nowEpoch ||
      challenge.attempts >= maxAttempts ||
      challenge.consumedAt
    ) {
      throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
    }
    challenge.attempts += 1;
    return structuredClone(challenge);
  }

  async getTestOtpChallenge(destinationHash) {
    const challenge = this.testOtpChallenges.get(destinationHash);
    return challenge ? structuredClone(challenge) : null;
  }

  async putTestOtpChallenge(challenge, { expectedChallengeId, nowEpoch }) {
    const destinationHash = challenge.destinationHash || challenge.phoneHash;
    const existing = this.testOtpChallenges.get(destinationHash);
    if (
      (existing && existing.challengeId !== expectedChallengeId &&
        existing.expiresAtEpoch > nowEpoch && !existing.verifiedAt) ||
      (expectedChallengeId && existing?.challengeId !== expectedChallengeId)
    ) {
      throw new AppError(409, 'The test OTP changed. Request a new code.', 'TEST_OTP_CONFLICT');
    }
    this.testOtpChallenges.set(destinationHash, structuredClone(challenge));
  }

  async restoreTestOtpChallenge(challenge, expectedChallengeId) {
    const destinationHash = challenge.destinationHash || challenge.phoneHash;
    if (this.testOtpChallenges.get(destinationHash)?.challengeId === expectedChallengeId) {
      this.testOtpChallenges.set(destinationHash, structuredClone(challenge));
    }
  }

  async discardTestOtpChallenge(destinationHash, challengeId) {
    if (this.testOtpChallenges.get(destinationHash)?.challengeId === challengeId) {
      this.testOtpChallenges.delete(destinationHash);
    }
  }

  async reserveTestOtpResend({ destinationHash, phoneHash, challengeId, nowEpoch, cooldownSeconds, maxAttempts }) {
    const challenge = this.testOtpChallenges.get(destinationHash || phoneHash);
    if (
      !challenge ||
      challenge.challengeId !== challengeId ||
      challenge.expiresAtEpoch <= nowEpoch ||
      challenge.lastSentAtEpoch > nowEpoch - cooldownSeconds ||
      challenge.attempts >= maxAttempts ||
      challenge.verifiedAt
    ) {
      throw new AppError(429, 'Wait before requesting another test code.', 'TEST_OTP_RESEND_COOLDOWN');
    }
    challenge.lastSentAtEpoch = nowEpoch;
    return structuredClone(challenge);
  }

  async incrementTestOtpAttempts({ destinationHash, phoneHash, challengeId, nowEpoch, maxAttempts }) {
    const challenge = this.testOtpChallenges.get(destinationHash || phoneHash);
    if (
      !challenge ||
      challenge.challengeId !== challengeId ||
      challenge.expiresAtEpoch <= nowEpoch ||
      challenge.attempts >= maxAttempts ||
      challenge.verifiedAt
    ) {
      throw new AppError(400, 'The test code is invalid or expired.', 'TEST_OTP_INVALID');
    }
    challenge.attempts += 1;
    return structuredClone(challenge);
  }

  async consumeTestOtpChallenge({ destinationHash, phoneHash, challengeId, otpHash, nowEpoch, maxAttempts }) {
    const challenge = this.testOtpChallenges.get(destinationHash || phoneHash);
    if (
      !challenge ||
      challenge.challengeId !== challengeId ||
      challenge.otpHash !== otpHash ||
      challenge.expiresAtEpoch <= nowEpoch ||
      challenge.attempts >= maxAttempts ||
      challenge.verifiedAt
    ) {
      throw new AppError(400, 'The test code is invalid or expired.', 'TEST_OTP_INVALID');
    }
    challenge.verifiedAt = new Date(nowEpoch * 1000).toISOString();
    challenge.ttl = nowEpoch;
    delete challenge.encryptedOtp;
    return structuredClone(challenge);
  }

  async consumeOtpChallenge({
    userId,
    purpose,
    channel,
    challengeId,
    otpHash,
    nowEpoch,
    maxAttempts,
    updates = {},
    incrementAuthVersion = false,
  }) {
    const key = `${userId}#${purpose}#${channel}`;
    const challenge = this.otpChallenges.get(key);
    const user = this.users.get(userId);
    if (
      !challenge ||
      !user ||
      challenge.challengeId !== challengeId ||
      challenge.otpHash !== otpHash ||
      challenge.expiresAtEpoch <= nowEpoch ||
      challenge.attempts >= maxAttempts ||
      challenge.consumedAt
    ) {
      throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
    }
    challenge.consumedAt = new Date(nowEpoch * 1000).toISOString();
    challenge.ttl = nowEpoch;
    Object.assign(user, structuredClone(updates));
    if (incrementAuthVersion) user.authVersion = (user.authVersion || 0) + 1;
    return structuredClone(user);
  }

  async consumeContactChange({
    userId,
    purpose,
    channel,
    challengeId,
    otpHash,
    nowEpoch,
    maxAttempts,
    contactType,
    value,
    normalizedValue,
    accountStatus,
  }) {
    const key = `${userId}#${purpose}#${channel}`;
    const challenge = this.otpChallenges.get(key);
    const user = this.users.get(userId);
    const owners = contactType === 'email' ? this.emailOwners : this.phoneOwners;
    const oldNormalized = contactType === 'email' ? user?.normalizedEmail : user?.normalizedPhoneNumber;
    const owner = owners.get(normalizedValue);
    if (
      !challenge ||
      !user ||
      challenge.challengeId !== challengeId ||
      challenge.otpHash !== otpHash ||
      challenge.expiresAtEpoch <= nowEpoch ||
      challenge.attempts >= maxAttempts ||
      challenge.consumedAt
    ) {
      throw new AppError(400, 'The verification code is invalid or expired.', 'OTP_INVALID');
    }
    if (owner && owner !== userId) {
      throw new AppError(409, 'That contact detail is already in use.', 'CONTACT_ALREADY_REGISTERED');
    }
    if (oldNormalized) owners.delete(oldNormalized);
    owners.set(normalizedValue, userId);
    if (contactType === 'email') {
      user.email = value;
      user.normalizedEmail = normalizedValue;
      user.emailVerified = true;
    } else {
      user.phoneNumber = value;
      user.normalizedPhoneNumber = normalizedValue;
      user.phoneVerified = true;
    }
    user.accountStatus = accountStatus;
    user.updatedAt = new Date(nowEpoch * 1000).toISOString();
    challenge.consumedAt = user.updatedAt;
    challenge.ttl = nowEpoch;
    return structuredClone(user);
  }

  async createSession(session) {
    if (this.sessions.has(session.tokenHash)) {
      throw new AppError(409, 'Unable to create a session. Please sign in again.', 'SESSION_CONFLICT');
    }
    this.sessions.set(session.tokenHash, structuredClone(session));
    return structuredClone(session);
  }

  async getSession(tokenHash) {
    const session = this.sessions.get(tokenHash);
    return session ? structuredClone(session) : null;
  }

  async touchSession(tokenHash, lastActivityAt) {
    const session = this.sessions.get(tokenHash);
    if (!session || session.revokedAt || session.expiresAtEpoch <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    session.lastActivityAt = lastActivityAt;
    return structuredClone(session);
  }

  async revokeSession(tokenHash, revokedAt) {
    const session = this.sessions.get(tokenHash);
    if (session && !session.revokedAt) session.revokedAt = revokedAt;
  }

  async recordFailedLogin(userId, { maxAttempts, lockoutSeconds, nowEpoch }) {
    const user = this.users.get(userId);
    if (!user) return;
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= maxAttempts) {
      user.lockedUntilEpoch = nowEpoch + lockoutSeconds;
    }
  }

  async clearFailedLogin(userId) {
    const user = this.users.get(userId);
    if (user) {
      user.failedLoginAttempts = 0;
      delete user.lockedUntilEpoch;
    }
  }

  async promoteFirstAdmin(userId) {
    const user = this.users.get(userId);
    if (this.adminBootstrapClaimed || !user || !user.emailVerified || user.role !== 'GUEST') {
      throw new AppError(409, 'Administrator bootstrap is unavailable or already completed.', 'ADMIN_BOOTSTRAP_CLOSED');
    }
    user.role = 'ADMIN';
    user.updatedAt = new Date().toISOString();
    user.authVersion = (user.authVersion || 0) + 1;
    this.adminBootstrapClaimed = true;
    return structuredClone(user);
  }

  async setUserRole(userId, role, expectedRole) {
    const user = this.users.get(userId);
    if (!user || user.role !== expectedRole) {
      throw new AppError(409, 'The account role changed. Reload and try again.', 'ROLE_CHANGE_CONFLICT');
    }
    if (
      role === 'ADMIN' &&
      (!user.emailVerified || user.accountStatus !== 'ACTIVE' || typeof user.passwordHash !== 'string')
    ) {
      throw new AppError(409, 'Only verified active accounts can become administrators.', 'ROLE_ACCOUNT_INELIGIBLE');
    }
    user.role = role;
    user.updatedAt = new Date().toISOString();
    user.authVersion = (user.authVersion || 0) + 1;
    return structuredClone(user);
  }

  async setUserAccountStatus(userId, accountStatus, expectedUpdatedAt) {
    const user = this.users.get(userId);
    if (!user) throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
    if (expectedUpdatedAt && user.updatedAt !== expectedUpdatedAt) {
      throw new AppError(409, 'The user account changed. Reload and try again.', 'USER_CONFLICT');
    }
    user.accountStatus = accountStatus;
    user.updatedAt = new Date().toISOString();
    user.authVersion = (user.authVersion || 0) + 1;
    return structuredClone(user);
  }

  async listGuests({ search, role, accountStatus, sortBy = 'createdAt', sortDirection = 'desc', limit = 25, cursor } = {}) {
    const decoded = cursor ? decodeCursor(cursor) : null;
    if (decoded && (decoded.sortBy !== sortBy || decoded.sortDirection !== sortDirection)) {
      throw new AppError(400, 'Pagination cursor does not match the current sort.', 'PAGINATION_CURSOR_INVALID');
    }
    const offset = decoded?.offset ?? 0;
    if (!Number.isInteger(offset) || offset < 0) {
      throw new AppError(400, 'Invalid pagination cursor.', 'PAGINATION_CURSOR_INVALID');
    }
    const needle = search ? search.toLowerCase() : '';
    const matching = [...this.users.values()]
      .filter((user) => {
        if (role && user.role !== role) return false;
        if (accountStatus && user.accountStatus !== accountStatus) return false;
        if (needle) {
          const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ');
          const haystack = [user.userId, fullName, user.email, user.phoneNumber]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp;
        if (sortBy === 'name') {
          const aName = [a.firstName, a.lastName].filter(Boolean).join(' ').toLowerCase();
          const bName = [b.firstName, b.lastName].filter(Boolean).join(' ').toLowerCase();
          cmp = aName.localeCompare(bName);
        } else if (sortBy === 'email') {
          cmp = (a.email || '').toLowerCase().localeCompare((b.email || '').toLowerCase());
        } else {
          cmp = String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
        }
        if (cmp === 0) cmp = String(a.userId).localeCompare(String(b.userId));
        return sortDirection === 'desc' ? -cmp : cmp;
      });

    const slice = matching.slice(offset, offset + limit).map((u) => structuredClone(u));
    const hasNextPage = offset + limit < matching.length;
    const nextCursor = hasNextPage ? encodeCursor({ offset: offset + limit, sortBy, sortDirection }) : null;
    return {
      guests: slice,
      page: { limit, hasNextPage, nextCursor, sortBy, sortDirection },
    };
  }

  async cancelBooking(bookingId, nights, expectedStatus = 'CONFIRMED', cancellationPatch = {}) {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    if (booking.status === 'CANCELLED') return structuredClone(booking);
    if (booking.status !== expectedStatus) {
      throw new AppError(409, 'This booking cannot be cancelled.', 'INVALID_BOOKING_TRANSITION');
    }
    if (
      expectedStatus === 'PENDING_PAYMENT' &&
      booking.holdExpiresAtEpoch <= Math.floor(Date.now() / 1000)
    ) {
      throw new AppError(409, 'The payment hold has expired.', 'PAYMENT_HOLD_EXPIRED');
    }
    if (expectedStatus === 'CONFIRMED' && booking.checkIn <= getHotelTodayISODate()) {
      throw new AppError(409, 'A stay that has started cannot be cancelled online.', 'CANCELLATION_CLOSED');
    }

    booking.status = 'CANCELLED';
    booking.updatedAt = cancellationPatch.updatedAt || new Date().toISOString();
    if (cancellationPatch.cancellation) {
      booking.cancellation = structuredClone(cancellationPatch.cancellation);
    }
    if (cancellationPatch.timeline) {
      booking.timeline = structuredClone(cancellationPatch.timeline);
    }
    for (const night of nights) {
      const key = `${night.roomId}#${night.date}`;
      const reservation = this.reservations.get(key);
      if (reservation?.bookingId === bookingId) {
        reservation.status = 'RELEASED';
        reservation.updatedAt = booking.updatedAt;
        delete reservation.holdExpiresAtEpoch;
        delete reservation.ttl;
      }
    }
    return structuredClone(booking);
  }

  async modifyBooking(
    bookingId,
    {
      expectedUpdatedAt,
      updatedBooking,
      nightsToRelease = [],
      nightsToReserve = [],
      nowEpoch = Math.floor(Date.now() / 1000),
    }
  ) {
    const current = this.bookings.get(bookingId);
    if (!current) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    if (expectedUpdatedAt && current.updatedAt !== expectedUpdatedAt) {
      throw new AppError(409, 'The booking changed. Reload and try again.', 'BOOKING_CONFLICT');
    }

    const roomIdsToReserve = [...new Set(nightsToReserve.map((night) => night.roomId))];
    for (const roomId of roomIdsToReserve) {
      if (this.rooms.get(roomId)?.status !== 'ACTIVE') {
        throw new AppError(409, 'This room is no longer available for reservation.', 'ROOM_UNAVAILABLE');
      }
    }

    for (const night of nightsToReserve) {
      const existing = this.reservations.get(`${night.roomId}#${night.date}`);
      if (
        existing &&
        existing.bookingId !== bookingId &&
        (existing.status === 'ACTIVE' ||
          (existing.status === 'HELD' && existing.holdExpiresAtEpoch > nowEpoch))
      ) {
        throw new AppError(409, 'One or more selected rooms are unavailable for the updated dates.', 'ROOM_UNAVAILABLE');
      }
    }

    const nowIso = updatedBooking.updatedAt || new Date(nowEpoch * 1000).toISOString();
    for (const night of nightsToRelease) {
      const reservation = this.reservations.get(`${night.roomId}#${night.date}`);
      if (reservation?.bookingId === bookingId) {
        reservation.status = 'RELEASED';
        reservation.updatedAt = nowIso;
        delete reservation.holdExpiresAtEpoch;
        delete reservation.ttl;
      }
    }

    const targetReservationStatus = updatedBooking.status === 'PENDING_PAYMENT' ? 'HELD' : 'ACTIVE';
    for (const night of nightsToReserve) {
      this.reservations.set(`${night.roomId}#${night.date}`, {
        bookingId,
        status: targetReservationStatus,
        ...(targetReservationStatus === 'HELD' ? { holdExpiresAtEpoch: updatedBooking.holdExpiresAtEpoch } : {}),
        updatedAt: nowIso,
      });
    }

    this.bookings.set(bookingId, structuredClone(updatedBooking));
    return structuredClone(updatedBooking);
  }

  async updateBookingFields(bookingId, updates = {}) {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    Object.assign(booking, structuredClone(updates));
    return structuredClone(booking);
  }

  async setBookingStatus(bookingId, status) {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    if (booking.status === status) return structuredClone(booking);
    if (booking.status !== 'CONFIRMED' || status !== 'COMPLETED') {
      throw new AppError(409, 'This booking status transition is not permitted.', 'INVALID_BOOKING_TRANSITION');
    }
    if (booking.checkOut > getHotelTodayISODate()) {
      throw new AppError(409, 'A booking cannot be completed before check-out.', 'STAY_NOT_COMPLETED');
    }
    booking.status = status;
    booking.updatedAt = new Date().toISOString();
    return structuredClone(booking);
  }

  async transitionBookingStatus(bookingId, { expectedStatus, expectedUpdatedAt, nextStatus, patch = {} }) {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    if (booking.status === nextStatus) return structuredClone(booking);
    if (booking.status !== expectedStatus) {
      throw new AppError(409, 'This booking status transition is not permitted.', 'INVALID_BOOKING_TRANSITION');
    }
    if (expectedUpdatedAt && booking.updatedAt !== expectedUpdatedAt) {
      throw new AppError(409, 'The booking changed. Reload and try again.', 'BOOKING_CONFLICT');
    }
    Object.assign(booking, structuredClone(patch), {
      status: nextStatus,
      updatedAt: patch.updatedAt || new Date().toISOString(),
    });
    return structuredClone(booking);
  }

  async cancelAdminBooking(bookingId, { expectedStatus, expectedUpdatedAt, nightsToRelease = [], cancellation }) {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    if (booking.status === 'CANCELLED') return structuredClone(booking);
    if (booking.status !== expectedStatus) {
      throw new AppError(409, 'This booking cannot be cancelled.', 'INVALID_BOOKING_TRANSITION');
    }
    if (expectedUpdatedAt && booking.updatedAt !== expectedUpdatedAt) {
      throw new AppError(409, 'The booking changed. Reload and try again.', 'BOOKING_CONFLICT');
    }
    const now = cancellation?.at || new Date().toISOString();
    booking.status = 'CANCELLED';
    booking.cancellation = structuredClone(cancellation);
    booking.updatedAt = now;
    for (const night of nightsToRelease) {
      const key = `${night.roomId}#${night.date}`;
      const reservation = this.reservations.get(key);
      if (reservation?.bookingId === bookingId && ['HELD', 'ACTIVE'].includes(reservation.status)) {
        reservation.status = 'RELEASED';
        reservation.updatedAt = now;
        delete reservation.holdExpiresAtEpoch;
        delete reservation.ttl;
      }
    }
    return structuredClone(booking);
  }

  async beginRefund(bookingId, { expectedUpdatedAt, idempotencyKey, amountPaise, reason, actorUserId, requestedAt }) {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    const existingHistory = booking.refund?.history || [];
    if (existingHistory.some((item) => item.idempotencyKey === idempotencyKey && item.status === 'PROCESSED')) {
      return { alreadyProcessed: true, booking: structuredClone(booking) };
    }
    if (booking.paymentStatus === 'REFUND_PENDING') {
      throw new AppError(409, 'A refund is already in progress for this booking.', 'REFUND_ALREADY_PROCESSED');
    }
    if (expectedUpdatedAt && booking.updatedAt !== expectedUpdatedAt) {
      throw new AppError(409, 'The booking changed. Reload and try again.', 'BOOKING_CONFLICT');
    }

    const previousStatus = booking.status;
    const previousPaymentStatus = booking.paymentStatus;
    booking.paymentStatus = 'REFUND_PENDING';
    if (booking.status !== 'CANCELLED') {
      booking.status = 'REFUND_PENDING';
    }
    booking.refundPending = {
      idempotencyKey,
      amountPaise,
      reason,
      actorUserId,
      requestedAt,
      previousStatus,
      previousPaymentStatus,
    };
    booking.updatedAt = requestedAt;
    return { alreadyProcessed: false, booking: structuredClone(booking) };
  }

  async completeRefund(
    bookingId,
    {
      idempotencyKey,
      providerRefundId,
      provider,
      amountPaise,
      totalRefundedPaise,
      nextStatus,
      nextPaymentStatus,
      reason,
      actorUserId,
      processedAt,
    }
  ) {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    const prevRefund = booking.refund || { totalRefundedPaise: 0, history: [] };
    const historyItem = {
      idempotencyKey,
      providerRefundId,
      provider,
      amountPaise,
      status: 'PROCESSED',
      reason,
      actorUserId,
      processedAt,
    };
    booking.status = nextStatus;
    booking.paymentStatus = nextPaymentStatus;
    booking.refund = {
      latestRefundId: providerRefundId,
      latestAmountPaise: amountPaise,
      totalRefundedPaise,
      status: nextPaymentStatus,
      reason,
      actorUserId,
      processedAt,
      history: [...(prevRefund.history || []), historyItem],
    };
    delete booking.refundPending;
    booking.updatedAt = processedAt;
    return structuredClone(booking);
  }

  async failRefund(
    bookingId,
    { idempotencyKey, failureCode, failureMessage, restoreStatus, restorePaymentStatus, failedAt }
  ) {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new AppError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
    const prevRefund = booking.refund || { totalRefundedPaise: 0, history: [] };
    booking.status = restoreStatus;
    booking.paymentStatus = restorePaymentStatus;
    booking.refund = {
      ...prevRefund,
      lastFailure: {
        idempotencyKey,
        code: failureCode || 'REFUND_PROVIDER_FAILED',
        message: failureMessage || 'Refund provider failed.',
        failedAt,
      },
      history: [
        ...(prevRefund.history || []),
        {
          idempotencyKey,
          status: 'FAILED',
          failureCode: failureCode || 'REFUND_PROVIDER_FAILED',
          failureMessage: failureMessage || 'Refund provider failed.',
          failedAt,
        },
      ],
    };
    delete booking.refundPending;
    booking.updatedAt = failedAt;
    return structuredClone(booking);
  }

  // --- Editorial Content Methods ---

  async listContent({ contentType, status, limit = 50, cursor } = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const decoded = cursor ? decodeCursor(cursor) : null;
    const offset = decoded?.offset || 0;

    let items = [...this.content.values()];
    if (contentType) {
      if (!CONTENT_TYPES.includes(contentType)) {
        throw new AppError(400, 'Unsupported editorial content type.', 'INVALID_CONTENT_TYPE');
      }
      items = items.filter((item) => item.contentType === contentType);
    }
    if (status) {
      items = items.filter((item) => item.status === status);
    }

    items.sort((a, b) => {
      if (contentType) {
        const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
        if (orderDiff !== 0) return orderDiff;
        return String(a.contentId).localeCompare(String(b.contentId));
      }
      const timeDiff = String(b.updatedAt).localeCompare(String(a.updatedAt));
      if (timeDiff !== 0) return timeDiff;
      return String(a.contentId).localeCompare(String(b.contentId));
    });

    const pageItems = items.slice(offset, offset + safeLimit).map((item) => structuredClone(item));
    const hasNextPage = offset + safeLimit < items.length;
    const nextCursor = hasNextPage ? encodeCursor({ offset: offset + safeLimit }) : null;

    return {
      items: pageItems,
      page: {
        limit: safeLimit,
        hasNextPage,
        nextCursor,
        total: items.length,
      },
    };
  }

  async getContent(contentType, contentId) {
    const item = this.content.get(`${contentType}#${contentId}`);
    return item ? structuredClone(item) : null;
  }

  async getContentBySlug(contentType, slug) {
    const contentId = this.contentSlugs.get(`${contentType}#${slug}`);
    if (!contentId) return null;
    return this.getContent(contentType, contentId);
  }

  async createContent(item) {
    const key = `${item.contentType}#${item.contentId}`;
    const slugKey = `${item.contentType}#${item.slug}`;
    if (this.content.has(key)) {
      throw new AppError(409, 'Editorial content with this ID already exists.', 'CONTENT_EXISTS');
    }
    if (this.contentSlugs.has(slugKey)) {
      throw new AppError(409, `Slug "${item.slug}" is already in use for ${item.contentType}.`, 'CONTENT_SLUG_EXISTS');
    }
    this.content.set(key, structuredClone(item));
    this.contentSlugs.set(slugKey, item.contentId);
    return structuredClone(item);
  }

  async updateContent(item, { previousSlug, expectedVersion, expectedUpdatedAt } = {}) {
    const key = `${item.contentType}#${item.contentId}`;
    const current = this.content.get(key);
    if (!current) {
      throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
    }
    if (expectedVersion !== undefined && current.version !== expectedVersion) {
      throw new AppError(409, 'Content was modified by another editor. Reload and try again.', 'CONTENT_CONFLICT');
    }
    if (expectedUpdatedAt !== undefined && current.updatedAt !== expectedUpdatedAt) {
      throw new AppError(409, 'Content was modified by another editor. Reload and try again.', 'CONTENT_CONFLICT');
    }
    if (previousSlug && previousSlug !== item.slug) {
      const newSlugKey = `${item.contentType}#${item.slug}`;
      if (this.contentSlugs.has(newSlugKey)) {
        throw new AppError(409, `Slug "${item.slug}" is already in use for ${item.contentType}.`, 'CONTENT_SLUG_EXISTS');
      }
      this.contentSlugs.delete(`${item.contentType}#${previousSlug}`);
      this.contentSlugs.set(newSlugKey, item.contentId);
    }
    this.content.set(key, structuredClone(item));
    return structuredClone(item);
  }

  async _transitionContentStatus(contentType, contentId, nextStatus, { expectedVersion, expectedUpdatedAt, actorUserId } = {}) {
    const key = `${contentType}#${contentId}`;
    const current = this.content.get(key);
    if (!current) {
      throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
    }
    if (expectedVersion !== undefined && current.version !== expectedVersion) {
      throw new AppError(409, 'Content was modified by another editor. Reload and try again.', 'CONTENT_CONFLICT');
    }
    if (expectedUpdatedAt !== undefined && current.updatedAt !== expectedUpdatedAt) {
      throw new AppError(409, 'Content was modified by another editor. Reload and try again.', 'CONTENT_CONFLICT');
    }
    const now = new Date().toISOString();
    const updated = {
      ...current,
      status: nextStatus,
      version: (current.version ?? 1) + 1,
      updatedAt: now,
      updatedBy: actorUserId || current.updatedBy || null,
      publishedAt: nextStatus === 'PUBLISHED' ? (current.publishedAt || now) : (current.publishedAt || null),
    };
    this.content.set(key, structuredClone(updated));
    return structuredClone(updated);
  }

  async publishContent(contentType, contentId, options = {}) {
    return this._transitionContentStatus(contentType, contentId, 'PUBLISHED', options);
  }

  async unpublishContent(contentType, contentId, options = {}) {
    return this._transitionContentStatus(contentType, contentId, 'DRAFT', options);
  }

  async archiveContent(contentType, contentId, options = {}) {
    return this._transitionContentStatus(contentType, contentId, 'ARCHIVED', options);
  }

  async restoreContent(contentType, contentId, options = {}) {
    return this._transitionContentStatus(contentType, contentId, 'DRAFT', options);
  }

  async deleteContent(contentType, contentId) {
    const key = `${contentType}#${contentId}`;
    const current = this.content.get(key);
    if (!current) return false;
    this.content.delete(key);
    this.contentSlugs.delete(`${contentType}#${current.slug}`);
    for (const assetId of [
      current.imageAsset?.assetId,
      current.heroImageAsset?.assetId,
      current.aboutImageAsset?.assetId,
      ...(current.secondaryImageAssets || []).map((asset) => asset.assetId),
    ].filter(Boolean)) {
      this.contentAssets.delete(assetId);
    }
    return true;
  }

  async deleteFacilities() {
    const items = [...this.content.entries()]
      .filter(([, item]) => item.contentType === 'FACILITY')
      .map(([key]) => key);
    for (const key of items) {
      const [, contentId] = key.split('#');
      await this.deleteContent('FACILITY', contentId);
    }
    return items.length;
  }

  async listFacilities() {
    return [...this.content.values()].filter((item) => item.contentType === 'FACILITY');
  }

  async getContentAsset(assetId) {
    const asset = this.contentAssets.get(assetId);
    return asset ? structuredClone(asset) : null;
  }

  async saveContentAsset(asset) {
    this.contentAssets.set(asset.assetId, structuredClone(asset));
    return structuredClone(asset);
  }

  async deleteContentAsset(assetId) {
    this.contentAssets.delete(assetId);
  }

  async attachContentAsset(contentType, contentId, asset, { field = 'image', actorUserId } = {}) {
    const key = `${contentType}#${contentId}`;
    const current = this.content.get(key);
    if (!current) {
      throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
    }
    await this.saveContentAsset(asset);
    const now = new Date().toISOString();
    const updated = {
      ...current,
      version: (current.version ?? 1) + 1,
      updatedAt: now,
      updatedBy: actorUserId || current.updatedBy || null,
    };
    if (field === 'heroImage') {
      updated.heroImageAsset = structuredClone(asset);
    } else if (field === 'aboutImage') {
      updated.aboutImageAsset = structuredClone(asset);
    } else if (field === 'secondaryImage') {
      updated.secondaryImageAssets = [...(current.secondaryImageAssets || []), structuredClone(asset)];
    } else {
      updated.imageAsset = structuredClone(asset);
    }
    this.content.set(key, structuredClone(updated));
    return structuredClone(updated);
  }

  async detachContentAsset(contentType, contentId, assetId, { actorUserId } = {}) {
    const key = `${contentType}#${contentId}`;
    const current = this.content.get(key);
    if (!current) {
      throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
    }
    const now = new Date().toISOString();
    const updated = {
      ...current,
      version: (current.version ?? 1) + 1,
      updatedAt: now,
      updatedBy: actorUserId || current.updatedBy || null,
    };
    if (updated.imageAsset?.assetId === assetId) updated.imageAsset = null;
    if (updated.heroImageAsset?.assetId === assetId) updated.heroImageAsset = null;
    if (updated.aboutImageAsset?.assetId === assetId) updated.aboutImageAsset = null;
    if (Array.isArray(updated.secondaryImageAssets)) {
      updated.secondaryImageAssets = updated.secondaryImageAssets.filter((a) => a?.assetId !== assetId);
    }
    this.content.set(key, structuredClone(updated));
    this.contentAssets.delete(assetId);
    return structuredClone(updated);
  }
}
