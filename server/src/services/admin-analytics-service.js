import { AppError } from '../utils/app-error.js';
import { getHotelTodayISODate, HOTEL_TIME_ZONE } from '../utils/dates.js';

function addUtcDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function enumerateUtcDates(from, to, maxDays) {
  const start = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  const diffDays = Math.round((end.getTime() - start.getTime()) / 86400000);
  if (diffDays <= 0) {
    throw new AppError(400, 'End date must be after start date.', 'INVALID_DATE_RANGE');
  }
  if (diffDays > maxDays) {
    throw new AppError(400, `Date range cannot exceed ${maxDays} days.`, 'REPORT_RANGE_TOO_LARGE');
  }
  return Array.from({ length: diffDays }, (_, i) => addUtcDays(from, i));
}

function isoWeekKey(dateStr) {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export async function getAdminAvailabilityCalendar(repository, query = {}, { now = Date.now } = {}) {
  const nowMs = now();
  const nowEpoch = Math.floor(nowMs / 1000);
  const todayUtc = getHotelTodayISODate(nowMs);
  const from = query.from || todayUtc;
  const to = query.to || addUtcDays(from, 14);
  const nights = enumerateUtcDates(from, to, 60);

  const allRooms = await repository.listRooms();
  const targetRooms = allRooms.filter((room) => {
    if (query.roomId && room.roomId !== query.roomId) return false;
    return room.status === 'ACTIVE' || Boolean(query.roomId);
  });

  // BatchGet reservations per room (no N+1 per-night queries)
  const roomReservations = await Promise.all(
    targetRooms.map((room) => repository.getReservations(room.roomId, nights))
  );

  // Collect unique active/held bookingIds to hydrate guest & status
  const bookingIds = new Set();
  for (const list of roomReservations) {
    for (const res of list) {
      if (res?.bookingId && (res.status === 'ACTIVE' || (res.status === 'HELD' && res.holdExpiresAtEpoch > nowEpoch))) {
        bookingIds.add(res.bookingId);
      }
    }
  }
  const bookingMap = new Map();
  await Promise.all(
    [...bookingIds].map(async (bookingId) => {
      const booking = await repository.getBooking(bookingId);
      if (booking) bookingMap.set(bookingId, booking);
    })
  );

  const rooms = targetRooms.map((room, roomIdx) => {
    const resByDate = new Map();
    for (const res of roomReservations[roomIdx] || []) {
      const date = res.date || (typeof res.SK === 'string' ? res.SK.replace(/^NIGHT#/, '') : '');
      if (date) resByDate.set(date, res);
    }

    const cells = nights
      .map((date) => {
        const res = resByDate.get(date);
        let cellStatus = 'AVAILABLE';
        let bookingSummary = null;

        if (res) {
          if (res.status === 'HELD' && res.holdExpiresAtEpoch > nowEpoch) {
            cellStatus = 'HELD';
            const b = bookingMap.get(res.bookingId);
            bookingSummary = b
              ? {
                  bookingId: b.bookingId,
                  guestName: [b.guest?.firstName, b.guest?.lastName].filter(Boolean).join(' '),
                  checkIn: b.checkIn,
                  checkOut: b.checkOut,
                  bookingStatus: b.status,
                  holdExpiresAt: b.holdExpiresAt || null,
                }
              : { bookingId: res.bookingId };
          } else if (res.status === 'ACTIVE') {
            const b = bookingMap.get(res.bookingId);
            cellStatus = b?.status === 'CHECKED_IN' ? 'CHECKED_IN' : 'CONFIRMED';
            bookingSummary = b
              ? {
                  bookingId: b.bookingId,
                  guestName: [b.guest?.firstName, b.guest?.lastName].filter(Boolean).join(' '),
                  checkIn: b.checkIn,
                  checkOut: b.checkOut,
                  bookingStatus: b.status,
                }
              : { bookingId: res.bookingId };
          } else if (res.status === 'RELEASED') {
            cellStatus = 'RELEASED';
          }
        }

        if (query.status && cellStatus !== query.status) {
          return null;
        }
        return {
          date,
          status: cellStatus,
          ...(bookingSummary || {}),
        };
      })
      .filter(Boolean);

    return {
      roomId: room.roomId,
      name: room.name,
      category: room.category,
      status: room.status,
      cells,
    };
  });

  return {
    range: {
      from,
      to,
      nights,
      timezone: HOTEL_TIME_ZONE,
      checkoutExclusive: true,
    },
    rooms,
  };
}

export async function getExpandedDashboardStats(repository, query = {}, { now = Date.now } = {}) {
  const nowMs = now();
  const nowEpoch = Math.floor(nowMs / 1000);
  const todayUtc = getHotelTodayISODate(nowMs);
  const from = query.from || addUtcDays(todayUtc, -6);
  const to = query.to || addUtcDays(todayUtc, 8);
  const trendDates = enumerateUtcDates(from, to, 90);
  const upcomingCutoff = addUtcDays(todayUtc, 7);

  const [rooms, bookings] = await Promise.all([
    repository.listRooms(),
    repository.listBookingsWindow({ maxItems: 1000 }),
  ]);

  const activeRooms = rooms.filter((room) => room.status === 'ACTIVE');
  const activeRoomIds = new Set(activeRooms.map((r) => r.roomId));

  const occupiedStatuses = new Set(['CONFIRMED', 'CHECKED_IN']);
  const occupiedTodayIds = new Set(
    bookings
      .filter(
        (b) =>
          occupiedStatuses.has(b.status) &&
          b.checkIn <= todayUtc &&
          b.checkOut > todayUtc
      )
      .map((b) => b.roomId)
  );

  const occupiedRoomsToday = activeRooms.filter((r) => occupiedTodayIds.has(r.roomId)).length;
  const availableRoomsToday = activeRooms.length - occupiedRoomsToday;
  const occupancyPercentage =
    activeRooms.length > 0 ? Math.round((occupiedRoomsToday / activeRooms.length) * 1000) / 10 : 0;

  const countsByStatus = {};
  for (const b of bookings) {
    countsByStatus[b.status] = (countsByStatus[b.status] || 0) + 1;
  }

  const arrivalsToday = bookings.filter(
    (b) => occupiedStatuses.has(b.status) && b.checkIn === todayUtc
  ).length;
  const departuresToday = bookings.filter(
    (b) => ['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'COMPLETED'].includes(b.status) && b.checkOut === todayUtc
  ).length;
  const inHouseBookings = bookings.filter((b) => b.status === 'CHECKED_IN');
  const currentInHouseGuests = inHouseBookings.reduce((sum, b) => sum + Number(b.guestCount || 0), 0);
  const upcomingArrivals = bookings.filter(
    (b) => b.status === 'CONFIRMED' && b.checkIn > todayUtc && b.checkIn <= upcomingCutoff
  ).length;
  const upcomingDepartures = bookings.filter(
    (b) => occupiedStatuses.has(b.status) && b.checkOut > todayUtc && b.checkOut <= upcomingCutoff
  ).length;
  const pendingPaymentHolds = bookings.filter(
    (b) => b.status === 'PENDING_PAYMENT' && (b.holdExpiresAtEpoch || 0) > nowEpoch
  ).length;
  const cancelledInPeriod = bookings.filter((b) => {
    if (b.status !== 'CANCELLED') return false;
    const refDate = (b.cancellation?.at || b.updatedAt || b.createdAt || '').slice(0, 10);
    return refDate >= from && refDate < to;
  }).length;

  const stayBookings = bookings.filter((b) =>
    ['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'COMPLETED'].includes(b.status)
  );
  const totalStayNights = stayBookings.reduce((sum, b) => sum + (b.nights?.length || 0), 0);
  const averageLengthOfStay =
    stayBookings.length > 0 ? Math.round((totalStayNights / stayBookings.length) * 10) / 10 : 0;

  const occupancyTrend = trendDates.map((date) => {
    const occupiedOnDate = new Set(
      bookings
        .filter(
          (b) =>
            occupiedStatuses.has(b.status) &&
            activeRoomIds.has(b.roomId) &&
            b.checkIn <= date &&
            b.checkOut > date
        )
        .map((b) => b.roomId)
    ).size;
    const availableOnDate = activeRooms.length - occupiedOnDate;
    return {
      date,
      occupiedRooms: occupiedOnDate,
      availableRooms: availableOnDate,
      occupancyPercentage:
        activeRooms.length > 0 ? Math.round((occupiedOnDate / activeRooms.length) * 1000) / 10 : 0,
    };
  });

  const roomUtilization = activeRooms.map((room) => {
    let occupiedNights = 0;
    for (const date of trendDates) {
      const isOccupied = bookings.some(
        (b) =>
          b.roomId === room.roomId &&
          occupiedStatuses.has(b.status) &&
          b.checkIn <= date &&
          b.checkOut > date
      );
      if (isOccupied) occupiedNights += 1;
    }
    const availableNights = trendDates.length;
    return {
      roomId: room.roomId,
      roomName: room.name,
      occupiedNights,
      availableNights,
      utilizationPercentage:
        availableNights > 0 ? Math.round((occupiedNights / availableNights) * 1000) / 10 : 0,
    };
  });

  return {
    totalRooms: activeRooms.length,
    totalActiveRooms: activeRooms.length,
    occupiedRooms: occupiedRoomsToday,
    occupiedRoomsToday,
    availableRooms: availableRoomsToday,
    availableRoomsToday,
    occupancyPercentage,
    arrivalsToday,
    departuresToday,
    currentInHouseGuests,
    inHouseBookingsCount: inHouseBookings.length,
    upcomingArrivals,
    upcomingDepartures,
    pendingPaymentHolds,
    cancelledInPeriod,
    averageLengthOfStay,
    totalBookings: bookings.length,
    confirmedBookings: countsByStatus.CONFIRMED || 0,
    checkedInBookings: countsByStatus.CHECKED_IN || 0,
    checkedOutBookings: countsByStatus.CHECKED_OUT || 0,
    cancelledBookings: countsByStatus.CANCELLED || 0,
    completedBookings: countsByStatus.COMPLETED || 0,
    pendingBookings: countsByStatus.PENDING_PAYMENT || 0,
    expiredBookings: countsByStatus.EXPIRED || 0,
    refundedBookings: (countsByStatus.REFUNDED || 0) + (countsByStatus.PARTIALLY_REFUNDED || 0),
    countsByStatus,
    roomUtilization,
    occupancyTrend,
    recentBookings: bookings.slice(0, 8),
    range: { from, to, today: todayUtc, timezone: HOTEL_TIME_ZONE },
    paymentSimulationEnabled: true,
  };
}

const GROSS_BOOKED_STATUSES = new Set([
  'CONFIRMED',
  'CHECKED_IN',
  'CHECKED_OUT',
  'COMPLETED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
]);

const CAPTURED_PAYMENT_STATUSES = new Set([
  'CAPTURED',
  'SIMULATED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
]);

export async function getAdminRevenueReport(repository, query = {}, { now = Date.now } = {}) {
  const todayUtc = getHotelTodayISODate(now());
  const from = query.from || addUtcDays(todayUtc, -29);
  const to = query.to || addUtcDays(todayUtc, 1);
  const dates = enumerateUtcDates(from, to, 366);
  const groupBy = query.groupBy || 'day';

  const [rooms, bookings] = await Promise.all([
    repository.listRooms(),
    repository.listBookingsWindow({ maxItems: 1000 }),
  ]);

  const activeRooms = rooms.filter((r) => r.status === 'ACTIVE');
  const filtered = bookings.filter((b) => {
    const checkInDate = b.checkIn || '';
    if (checkInDate < from || checkInDate >= to) return false;
    if (query.roomId && b.roomId !== query.roomId) return false;
    if (query.status && b.status !== query.status) return false;
    if (query.paymentStatus && b.paymentStatus !== query.paymentStatus) return false;
    return true;
  });

  let grossBookedPaise = 0;
  let capturedRevenuePaise = 0;
  let refundedAmountPaise = 0;
  let totalNights = 0;
  const groupsMap = new Map();

  for (const b of filtered) {
    const amountPaise = Number(b.paymentAmount || Math.round(Number(b.totalPrice || 0) * 100));
    const isGross = GROSS_BOOKED_STATUSES.has(b.status);
    const isCaptured = CAPTURED_PAYMENT_STATUSES.has(b.paymentStatus);
    const refundedPaise = Number(b.refund?.totalRefundedPaise || 0);
    const nightsCount = b.nights?.length || 0;

    if (isGross) {
      grossBookedPaise += amountPaise;
      totalNights += nightsCount;
    }
    if (isCaptured) {
      capturedRevenuePaise += amountPaise;
    }
    refundedAmountPaise += refundedPaise;

    let key;
    if (groupBy === 'room') key = b.roomName || b.roomId;
    else if (groupBy === 'category') key = b.roomCategory || 'Uncategorized';
    else if (groupBy === 'month') key = (b.checkIn || '').slice(0, 7);
    else if (groupBy === 'week') key = isoWeekKey(b.checkIn);
    else key = b.checkIn;

    const bucket = groupsMap.get(key) || {
      key,
      bookingsCount: 0,
      nightsCount: 0,
      grossBookedPaise: 0,
      capturedRevenuePaise: 0,
      refundedAmountPaise: 0,
      netRevenuePaise: 0,
    };
    bucket.bookingsCount += 1;
    if (isGross) {
      bucket.nightsCount += nightsCount;
      bucket.grossBookedPaise += amountPaise;
    }
    if (isCaptured) bucket.capturedRevenuePaise += amountPaise;
    bucket.refundedAmountPaise += refundedPaise;
    bucket.netRevenuePaise = bucket.capturedRevenuePaise - bucket.refundedAmountPaise;
    groupsMap.set(key, bucket);
  }

  const netRevenuePaise = capturedRevenuePaise - refundedAmountPaise;
  const bookingCount = filtered.length;
  const averageBookingValuePaise = bookingCount > 0 ? Math.round(grossBookedPaise / bookingCount) : 0;
  const averageDailyRatePaise = totalNights > 0 ? Math.round(grossBookedPaise / totalNights) : 0;

  return {
    range: { from, to, days: dates.length, timezone: HOTEL_TIME_ZONE, checkoutExclusive: true },
    groupBy,
    currency: 'INR',
    summary: {
      bookingCount,
      totalNights,
      grossBookedPaise,
      grossBookedInr: Math.round(grossBookedPaise / 100),
      capturedRevenuePaise,
      capturedRevenueInr: Math.round(capturedRevenuePaise / 100),
      refundedAmountPaise,
      refundedAmountInr: Math.round(refundedAmountPaise / 100),
      netRevenuePaise,
      netRevenueInr: Math.round(netRevenuePaise / 100),
      averageBookingValuePaise,
      averageBookingValueInr: Math.round(averageBookingValuePaise / 100),
      averageDailyRatePaise,
      averageDailyRateInr: Math.round(averageDailyRatePaise / 100),
    },
    occupancyContext: {
      activeRooms: activeRooms.length,
      totalAvailableRoomNights: activeRooms.length * dates.length,
      bookedRoomNights: totalNights,
    },
    rules: {
      grossBooked: 'Sum of bookings in CONFIRMED, CHECKED_IN, CHECKED_OUT, COMPLETED, PARTIALLY_REFUNDED, or REFUNDED status.',
      capturedRevenue: 'Sum of bookings with paymentStatus CAPTURED, SIMULATED, PARTIALLY_REFUNDED, or REFUNDED.',
      refundedAmount: 'Sum of successful provider/simulated refunds.',
      netRevenue: 'capturedRevenue minus refundedAmount.',
    },
    groups: [...groupsMap.values()].sort((a, b) => a.key.localeCompare(b.key)),
  };
}
