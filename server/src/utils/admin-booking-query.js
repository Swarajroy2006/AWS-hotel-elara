export const ADMIN_BOOKING_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'CHECKED_IN',
  'CHECKED_OUT',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
  'REFUND_PENDING',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
];

export const ADMIN_PAYMENT_STATUSES = [
  'CREATED',
  'FAILED',
  'SIMULATED',
  'CAPTURED',
  'EXPIRED',
  'REFUND_PENDING',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
];

export const ADMIN_BOOKING_SORT_FIELDS = [
  'createdAt',
  'checkIn',
  'checkOut',
  'guestName',
  'roomName',
  'totalPrice',
  'status',
];

export function normalizeAdminBookingFilters(raw = {}) {
  const checkInFrom = raw.checkInFrom || raw.from || undefined;
  const checkInTo = raw.checkInTo || raw.to || undefined;
  return {
    ...(raw.status ? { status: raw.status } : {}),
    ...(raw.paymentStatus ? { paymentStatus: raw.paymentStatus } : {}),
    ...(raw.roomId ? { roomId: raw.roomId } : {}),
    ...(raw.userId ? { userId: raw.userId } : {}),
    ...(checkInFrom ? { checkInFrom } : {}),
    ...(checkInTo ? { checkInTo } : {}),
    ...(raw.checkOutFrom ? { checkOutFrom: raw.checkOutFrom } : {}),
    ...(raw.checkOutTo ? { checkOutTo: raw.checkOutTo } : {}),
    ...(raw.createdFrom ? { createdFrom: raw.createdFrom } : {}),
    ...(raw.createdTo ? { createdTo: raw.createdTo } : {}),
    ...(raw.search ? { search: raw.search.trim() } : {}),
  };
}

export function matchesAdminBookingFilters(booking, filters = {}) {
  if (filters.status && booking.status !== filters.status) return false;
  if (filters.paymentStatus && booking.paymentStatus !== filters.paymentStatus) return false;
  if (filters.roomId && booking.roomId !== filters.roomId) return false;
  if (filters.userId && (booking.userId || booking.userSub) !== filters.userId) return false;
  if (filters.checkInFrom && booking.checkIn < filters.checkInFrom) return false;
  if (filters.checkInTo && booking.checkIn > filters.checkInTo) return false;
  if (filters.checkOutFrom && booking.checkOut < filters.checkOutFrom) return false;
  if (filters.checkOutTo && booking.checkOut > filters.checkOutTo) return false;
  const createdDate = typeof booking.createdAt === 'string' ? booking.createdAt.slice(0, 10) : '';
  if (filters.createdFrom && createdDate < filters.createdFrom) return false;
  if (filters.createdTo && createdDate > filters.createdTo) return false;

  if (filters.search) {
    const needle = filters.search.toLowerCase();
    const guestFullName = [booking.guest?.firstName, booking.guest?.lastName]
      .filter(Boolean)
      .join(' ');
    const haystack = [
      booking.bookingId,
      guestFullName,
      booking.guest?.email,
      booking.guest?.phoneNumber,
      booking.guest?.phone,
      booking.roomName,
      booking.roomId,
      booking.paymentId,
      booking.paymentAttemptId,
      booking.razorpayPaymentId,
      booking.razorpayOrderId,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(needle)) return false;
  }

  return true;
}

function sortValueForBooking(booking, sortBy) {
  switch (sortBy) {
    case 'checkIn':
      return booking.checkIn || '';
    case 'checkOut':
      return booking.checkOut || '';
    case 'guestName':
      return [booking.guest?.firstName, booking.guest?.lastName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
    case 'roomName':
      return (booking.roomName || '').toLowerCase();
    case 'totalPrice':
      return Number(booking.totalPrice || 0);
    case 'status':
      return booking.status || '';
    case 'createdAt':
    default:
      return booking.createdAt || '';
  }
}

export function compareAdminBookings(a, b, sortBy = 'createdAt', sortDirection = 'desc') {
  const left = sortValueForBooking(a, sortBy);
  const right = sortValueForBooking(b, sortBy);
  let cmp = typeof left === 'number' && typeof right === 'number'
    ? left - right
    : String(left).localeCompare(String(right));
  if (cmp === 0) {
    cmp = String(a.bookingId).localeCompare(String(b.bookingId));
  }
  return sortDirection === 'desc' ? -cmp : cmp;
}
