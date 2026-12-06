import { AppError } from '../utils/app-error.js';
import { safeUser } from './auth-service.js';
import { recordAuditEvent } from './audit-service.js';

const CAPTURED_PAYMENT_STATUSES = new Set([
  'CAPTURED',
  'SIMULATED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
]);

function summarizeGuestStats(bookings = []) {
  let totalCapturedSpendPaise = 0;
  for (const booking of bookings) {
    if (CAPTURED_PAYMENT_STATUSES.has(booking.paymentStatus)) {
      const amount = Number(booking.paymentAmount || Math.round(Number(booking.totalPrice || 0) * 100));
      const refunded = Number(booking.refund?.totalRefundedPaise || 0);
      totalCapturedSpendPaise += Math.max(0, amount - refunded);
    }
  }
  const sorted = [...bookings].sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );
  const mostRecent = sorted[0] || null;
  return {
    bookingCount: bookings.length,
    totalCapturedSpendPaise,
    totalCapturedSpendInr: Math.round(totalCapturedSpendPaise / 100),
    mostRecentBooking: mostRecent
      ? {
          bookingId: mostRecent.bookingId,
          roomName: mostRecent.roomName,
          checkIn: mostRecent.checkIn,
          checkOut: mostRecent.checkOut,
          status: mostRecent.status,
          totalPrice: mostRecent.totalPrice,
          createdAt: mostRecent.createdAt,
        }
      : null,
  };
}

function presentAdminGuest(user, bookings = []) {
  const safe = safeUser(user);
  return {
    ...safe,
    primaryChannel: user.primaryChannel || 'email',
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null,
    lastActivityAt: user.lastLoginAt || user.updatedAt || user.createdAt || null,
    ...summarizeGuestStats(bookings),
  };
}

export async function listAdminGuests(repository, query = {}) {
  const result = await repository.listGuests(query);
  const guests = await Promise.all(
    result.guests.map(async (user) => {
      const bookings = await repository.listBookings({ userId: user.userId, limit: 100 });
      return presentAdminGuest(user, bookings);
    })
  );
  return {
    guests,
    page: result.page,
  };
}

export async function getAdminGuestDetail(repository, userId) {
  const user = await repository.getUserById(userId);
  if (!user) throw new AppError(404, 'Guest not found.', 'USER_NOT_FOUND');

  const [bookings, auditResult] = await Promise.all([
    repository.listBookings({ userId, limit: 100 }),
    repository.listAuditLogs
      ? repository.listAuditLogs({ entityType: 'USER', entityId: userId, limit: 50 })
      : { logs: [] },
  ]);

  return {
    ...presentAdminGuest(user, bookings),
    bookings: bookings.map((b) => ({
      bookingId: b.bookingId,
      roomId: b.roomId,
      roomName: b.roomName,
      checkIn: b.checkIn,
      checkOut: b.checkOut,
      status: b.status,
      paymentStatus: b.paymentStatus,
      totalPrice: b.totalPrice,
      paymentAmount: b.paymentAmount,
      currency: b.currency || 'INR',
      createdAt: b.createdAt,
    })),
    auditTimeline: auditResult?.logs || [],
  };
}

export async function updateAdminGuestStatus(
  repository,
  actorUserId,
  targetUserId,
  { accountStatus, reason = '' },
  auditContext = {}
) {
  if (actorUserId === targetUserId) {
    throw new AppError(
      409,
      'Administrators cannot suspend or disable their own account.',
      'SELF_STATUS_CHANGE_DENIED'
    );
  }
  const current = await repository.getUserById(targetUserId);
  if (!current) throw new AppError(404, 'Guest not found.', 'USER_NOT_FOUND');
  if (current.accountStatus === accountStatus) {
    return getAdminGuestDetail(repository, targetUserId);
  }

  await repository.setUserAccountStatus(targetUserId, accountStatus, current.updatedAt);
  await recordAuditEvent(repository, {
    ...auditContext,
    action: 'USER_STATUS_CHANGE',
    entityType: 'USER',
    entityId: targetUserId,
    beforeSummary: { accountStatus: current.accountStatus },
    afterSummary: { accountStatus },
    reason,
  });

  return getAdminGuestDetail(repository, targetUserId);
}
