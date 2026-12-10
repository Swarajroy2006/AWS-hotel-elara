import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowCounterClockwiseIcon,
  MagnifyingGlassIcon,
  SlidersHorizontalIcon,
} from '@phosphor-icons/react';
import Button from '../../components/common/Button.jsx';
import DataTable from '../../components/admin/DataTable.jsx';
import DateRangeFilter from '../../components/admin/DateRangeFilter.jsx';
import EmptyState from '../../components/admin/EmptyState.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';
import PaginationControls from '../../components/admin/PaginationControls.jsx';
import StatusBadge from '../../components/admin/StatusBadge.jsx';
import { ROUTES } from '../../constants/routes.js';
import { getAdminBookingsPage, getAdminRooms } from '../../services/api/adminService.js';
import { formatCurrency, formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from '../../utils/formatters.js';

const BOOKING_STATUS_OPTIONS = [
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

const PAYMENT_STATUS_OPTIONS = [
  'CREATED',
  'FAILED',
  'SIMULATED',
  'CAPTURED',
  'EXPIRED',
  'REFUND_PENDING',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
];

const SORT_OPTIONS = [
  { value: 'createdAt', label: 'Created date' },
  { value: 'checkIn', label: 'Check-in date' },
  { value: 'checkOut', label: 'Check-out date' },
  { value: 'guestName', label: 'Guest name' },
  { value: 'roomName', label: 'Room name' },
  { value: 'totalPrice', label: 'Total amount' },
  { value: 'status', label: 'Status' },
];

function AdminBookingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [bookings, setBookings] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [page, setPage] = useState({ limit: 25, hasNextPage: false, nextCursor: null });
  const [cursorHistory, setCursorHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const search = searchParams.get('search') || '';
  const status = searchParams.get('status') || '';
  const paymentStatus = searchParams.get('paymentStatus') || '';
  const roomId = searchParams.get('roomId') || '';
  const checkInFrom = searchParams.get('checkInFrom') || '';
  const checkInTo = searchParams.get('checkInTo') || '';
  const sortBy = searchParams.get('sortBy') || 'createdAt';
  const sortDirection = searchParams.get('sortDirection') || 'desc';
  const limit = Number(searchParams.get('limit') || 25);
  const cursor = searchParams.get('cursor') || '';

  const updateParams = (updates, { resetCursor = true } = {}) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, val] of Object.entries(updates)) {
      if (val === '' || val === null || val === undefined) {
        next.delete(key);
      } else {
        next.set(key, String(val));
      }
    }
    if (resetCursor) {
      next.delete('cursor');
      setCursorHistory([]);
    }
    setSearchParams(next);
  };

  useEffect(() => {
    getAdminRooms()
      .then((list) => setRooms(list || []))
      .catch(() => {});
  }, []);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        ...(search ? { search } : {}),
        ...(status ? { status } : {}),
        ...(paymentStatus ? { paymentStatus } : {}),
        ...(roomId ? { roomId } : {}),
        ...(checkInFrom ? { checkInFrom } : {}),
        ...(checkInTo ? { checkInTo } : {}),
        sortBy,
        sortDirection,
        limit,
        ...(cursor ? { cursor } : {}),
      };
      const data = await getAdminBookingsPage(params);
      setBookings(data.bookings || []);
      setPage(data.page || { limit, hasNextPage: false, nextCursor: null });
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Unable to load bookings.');
    } finally {
      setLoading(false);
    }
  }, [search, status, paymentStatus, roomId, checkInFrom, checkInTo, sortBy, sortDirection, limit, cursor]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleNextPage = () => {
    if (!page.nextCursor) return;
    setCursorHistory((prev) => [...prev, cursor]);
    updateParams({ cursor: page.nextCursor }, { resetCursor: false });
  };

  const handlePrevPage = () => {
    const prev = [...cursorHistory];
    const previousCursor = prev.pop() ?? '';
    setCursorHistory(prev);
    updateParams({ cursor: previousCursor || null }, { resetCursor: false });
  };

  const columns = [
    {
      key: 'bookingId',
      label: 'Booking',
      render: (row) => (
        <div>
          <Link
            to={ROUTES.getAdminBookingDetail(row.bookingId)}
            className="font-medium text-elara-forest hover:underline"
          >
            {row.bookingId.slice(0, 12)}…
          </Link>
          <p className="text-xs text-elara-muted">
            {formatDateTimeDDMMYYYY(row.createdAt)}
          </p>
        </div>
      ),
    },
    {
      key: 'guest',
      label: 'Guest',
      render: (row) => (
        <div>
          <p className="font-medium text-elara-dark">
            {[row.guest?.firstName, row.guest?.lastName].filter(Boolean).join(' ') || 'Guest'}
          </p>
          <p className="text-xs text-elara-muted">{row.guest?.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'roomName',
      label: 'Room',
      render: (row) => (
        <div>
          <p>{row.roomName}</p>
          <p className="text-xs text-elara-muted">{row.nightCount} nights</p>
        </div>
      ),
    },
    {
      key: 'dates',
      label: 'Stay',
      render: (row) => (
        <span className="whitespace-nowrap text-xs">
          {formatDateDDMMYYYY(row.checkIn)} → {formatDateDDMMYYYY(row.checkOut)}
        </span>
      ),
    },
    {
      key: 'totalPrice',
      label: 'Amount',
      render: (row) => (
        <div>
          <p className="font-medium">{formatCurrency(row.totalPrice, row.currency)}</p>
          <StatusBadge status={row.paymentStatus} className="mt-1" />
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <Link
          to={ROUTES.getAdminBookingDetail(row.bookingId)}
          className="inline-flex items-center gap-1.5 rounded-lg border elara-hairline bg-white px-3 py-1.5 font-ui text-xs font-medium text-elara-forest transition-colors hover:border-elara-forest/30 hover:bg-elara-ivory"
        >
          <SlidersHorizontalIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Manage</span>
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-ui text-sm font-medium text-elara-gold">Reservations</p>
          <h2 className="font-display text-3xl text-elara-dark">Bookings & stays</h2>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setCursorHistory([]);
            setSearchParams({});
          }}
        >
          <ArrowCounterClockwiseIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Reset filters
        </Button>
      </div>

      <section aria-label="Booking filters" className="grid gap-3 rounded-xl border elara-hairline bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="font-ui text-xs font-medium text-elara-muted">Search</span>
          <div className="relative">
            <MagnifyingGlassIcon
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-elara-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder="Booking ID, guest, email, phone, room…"
              value={search}
              onChange={(e) => updateParams({ search: e.target.value })}
              className="h-10 w-full rounded-lg border border-elara-forest/20 bg-white pl-9 pr-3 text-sm"
            />
          </div>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-ui text-xs font-medium text-elara-muted">Booking status</span>
          <select
            value={status}
            onChange={(e) => updateParams({ status: e.target.value })}
            className="h-10 rounded-lg border border-elara-forest/20 bg-white px-3 text-sm"
          >
            <option value="">All statuses</option>
            {BOOKING_STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-ui text-[10px] uppercase tracking-[0.12em] text-elara-muted">Payment status</span>
          <select
            value={paymentStatus}
            onChange={(e) => updateParams({ paymentStatus: e.target.value })}
            className="h-10 rounded-sm border border-elara-forest/20 bg-white px-3 text-sm"
          >
            <option value="">All payment statuses</option>
            {PAYMENT_STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-ui text-[10px] uppercase tracking-[0.12em] text-elara-muted">Room</span>
          <select
            value={roomId}
            onChange={(e) => updateParams({ roomId: e.target.value })}
            className="h-10 rounded-sm border border-elara-forest/20 bg-white px-3 text-sm"
          >
            <option value="">All rooms</option>
            {rooms.map((room) => (
              <option key={room.roomId} value={room.roomId}>
                {room.name}
              </option>
            ))}
          </select>
        </label>

        <div className="sm:col-span-2">
          <DateRangeFilter
            from={checkInFrom}
            to={checkInTo}
            fromLabel="Check-in from"
            toLabel="Check-in to"
            onFromChange={(val) => updateParams({ checkInFrom: val })}
            onToChange={(val) => updateParams({ checkInTo: val })}
          />
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-ui text-[10px] uppercase tracking-[0.12em] text-elara-muted">Sort by</span>
          <select
            value={sortBy}
            onChange={(e) => updateParams({ sortBy: e.target.value })}
            className="h-10 rounded-sm border border-elara-forest/20 bg-white px-3 text-sm"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-ui text-[10px] uppercase tracking-[0.12em] text-elara-muted">Direction</span>
          <select
            value={sortDirection}
            onChange={(e) => updateParams({ sortDirection: e.target.value })}
            className="h-10 rounded-sm border border-elara-forest/20 bg-white px-3 text-sm"
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </label>
      </section>

      {error && <ErrorState message={error} onRetry={loadBookings} />}

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={bookings}
            rowKey="bookingId"
            emptyState={
              <EmptyState
                title="No bookings match these filters"
                message="Adjust the search text, status, or check-in date range."
              />
            }
          />
          <PaginationControls
            hasPrevPage={cursorHistory.length > 0}
            hasNextPage={Boolean(page.hasNextPage)}
            onPrev={handlePrevPage}
            onNext={handleNextPage}
            limit={limit}
            onLimitChange={(nextLimit) => updateParams({ limit: nextLimit })}
            itemCount={bookings.length}
          />
        </>
      )}
    </div>
  );
}

export default AdminBookingsPage;
