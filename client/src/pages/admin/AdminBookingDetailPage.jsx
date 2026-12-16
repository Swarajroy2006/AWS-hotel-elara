import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeftIcon,
  ReceiptIcon,
  SignInIcon,
  SignOutIcon,
  UserIcon,
  XCircleIcon,
} from '@phosphor-icons/react';
import Button from '../../components/common/Button.jsx';
import BookingTimeline from '../../components/admin/BookingTimeline.jsx';
import ConfirmActionDialog from '../../components/admin/ConfirmActionDialog.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';
import StatusBadge from '../../components/admin/StatusBadge.jsx';
import { ROUTES } from '../../constants/routes.js';
import {
  cancelAdminBooking,
  checkInAdminBooking,
  checkOutAdminBooking,
  getAdminBookingDetail,
  refundAdminBooking,
} from '../../services/api/adminService.js';
import { formatCurrency, formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from '../../utils/formatters.js';

function AdminBookingDetailPage() {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null); // 'check-in' | 'check-out' | 'cancel' | 'refund'
  const [busy, setBusy] = useState(false);

  const [overrideCheck, setOverrideCheck] = useState(false);
  const [reason, setReason] = useState('');
  const [refundAmountInr, setRefundAmountInr] = useState('');
  const [refundIdempotencyKey, setRefundIdempotencyKey] = useState('');

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const detail = await getAdminBookingDetail(bookingId);
      setBooking(detail);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Unable to load booking detail.');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const openDialog = (type) => {
    setActionError('');
    setOverrideCheck(false);
    setReason('');
    if (type === 'refund' && booking) {
      const captured = booking.payment?.amountPaise || 0;
      const alreadyRefunded = booking.refund?.totalRefundedPaise || 0;
      const remainingInr = Math.max(0, Math.round((captured - alreadyRefunded) / 100));
      setRefundAmountInr(String(remainingInr));
      setRefundIdempotencyKey(`rfnd-${booking.bookingId.slice(0, 8)}-${Date.now()}`);
    }
    setDialog(type);
  };

  const handleConfirm = async () => {
    if (!booking) return;
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      let updated;
      if (dialog === 'check-in') {
        updated = await checkInAdminBooking(booking.bookingId, {
          ...(overrideCheck ? { earlyCheckInOverride: true, overrideReason: reason } : {}),
          ...(reason && !overrideCheck ? { note: reason } : {}),
        });
        setNotice('Guest checked in.');
      } else if (dialog === 'check-out') {
        updated = await checkOutAdminBooking(booking.bookingId, {
          ...(overrideCheck ? { earlyCheckOutOverride: true, overrideReason: reason } : {}),
          ...(reason && !overrideCheck ? { note: reason } : {}),
        });
        setNotice('Guest checked out.');
      } else if (dialog === 'cancel') {
        updated = await cancelAdminBooking(booking.bookingId, {
          reason: reason || 'Cancelled by administrator',
          ...(booking.status === 'CHECKED_IN' ? { allowCheckedInCancel: true } : {}),
        });
        setNotice('Booking cancelled.');
      } else if (dialog === 'refund') {
        const amountPaise = Math.round(Number(refundAmountInr) * 100);
        updated = await refundAdminBooking(booking.bookingId, {
          amount: amountPaise,
          reason,
          idempotencyKey: refundIdempotencyKey,
        });
        setNotice('Refund processed.');
      }
      setBooking(updated);
      setDialog(null);
    } catch (requestError) {
      setActionError(requestError.response?.data?.error?.message || 'Action could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={8} />;
  if (error) return <ErrorState message={error} onRetry={loadDetail} />;
  if (!booking) return null;

  const canCheckIn = booking.status === 'CONFIRMED';
  const canCheckOut = booking.status === 'CHECKED_IN';
  const canCancel = ['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN'].includes(booking.status);
  const canRefund =
    ['SIMULATED', 'CAPTURED', 'PARTIALLY_REFUNDED'].includes(booking.payment?.status) &&
    ['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'COMPLETED', 'CANCELLED', 'PARTIALLY_REFUNDED'].includes(booking.status);

  const capturedPaise = booking.payment?.amountPaise || 0;
  const refundedPaise = booking.refund?.totalRefundedPaise || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to={ROUTES.ADMIN_BOOKINGS} className="inline-flex items-center gap-1.5 font-ui text-xs font-medium text-elara-forest hover:underline">
            <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to bookings</span>
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h2 className="font-display text-3xl text-elara-dark">Booking {booking.bookingId}</h2>
            <StatusBadge status={booking.status} />
            <StatusBadge status={booking.payment?.status} />
          </div>
          <p className="mt-1 text-xs text-elara-muted">
            Created {formatDateTimeDDMMYYYY(booking.createdAt)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canCheckIn && (
            <Button type="button" size="sm" onClick={() => openDialog('check-in')}>
              <SignInIcon className="h-4 w-4" aria-hidden="true" />
              Check in
            </Button>
          )}
          {canCheckOut && (
            <Button type="button" size="sm" onClick={() => openDialog('check-out')}>
              <SignOutIcon className="h-4 w-4" aria-hidden="true" />
              Check out
            </Button>
          )}
          {canRefund && (
            <Button type="button" variant="outline" size="sm" onClick={() => openDialog('refund')}>
              <ReceiptIcon className="h-4 w-4" aria-hidden="true" />
              Issue refund
            </Button>
          )}
          {canCancel && (
            <Button type="button" variant="outline" size="sm" onClick={() => openDialog('cancel')}>
              <XCircleIcon className="h-4 w-4" aria-hidden="true" />
              Cancel booking
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <p role="status" className="border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          {notice}
        </p>
      )}
      {actionError && (
        <p role="alert" className="border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {actionError}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border elara-hairline bg-white p-6 shadow-card">
          <h3 className="font-display text-2xl text-elara-dark">Guest & stay</h3>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-elara-muted">Guest name</dt>
              <dd className="font-medium text-elara-dark">
                {[booking.guest?.firstName, booking.guest?.lastName].filter(Boolean).join(' ') || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-elara-muted">Email</dt>
              <dd>{booking.guest?.email || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-elara-muted">Phone</dt>
              <dd>{booking.guest?.phoneNumber || booking.guestProfile?.phoneNumber || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-elara-muted">Guest profile</dt>
              <dd>
                {booking.userId ? (
                  <Link to={ROUTES.getAdminGuestDetail(booking.userId)} className="inline-flex items-center gap-1.5 text-elara-forest hover:underline">
                    <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>View guest account</span>
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-elara-muted">Room</dt>
              <dd className="font-medium">{booking.roomName} ({booking.roomId})</dd>
            </div>
            <div>
              <dt className="text-xs text-elara-muted">Occupancy</dt>
              <dd>{booking.guestCount} guests</dd>
            </div>
            <div>
              <dt className="text-xs text-elara-muted">Check-in (Asia/Kolkata)</dt>
              <dd>{formatDateDDMMYYYY(booking.checkIn)}</dd>
            </div>
            <div>
              <dt className="text-xs text-elara-muted">Check-out (exclusive, Asia/Kolkata)</dt>
              <dd>{formatDateDDMMYYYY(booking.checkOut)} ({booking.nightCount} nights)</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border elara-hairline bg-white p-6 shadow-card">
          <h3 className="font-display text-2xl text-elara-dark">Payment & refunds</h3>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-elara-muted">Rate per night</dt>
              <dd>{formatCurrency(booking.pricing?.pricePerNight || 0, booking.currency)}</dd>
            </div>
            <div>
              <dt className="text-xs text-elara-muted">Total booking amount</dt>
              <dd className="font-medium">{formatCurrency(booking.pricing?.totalPrice || 0, booking.currency)}</dd>
            </div>
            <div>
              <dt className="text-xs text-elara-muted">Payment status</dt>
              <dd><StatusBadge status={booking.payment?.status} /></dd>
            </div>
            <div>
              <dt className="text-xs text-elara-muted">Razorpay transaction ID</dt>
              <dd className="break-all font-mono text-xs">
                {booking.payment?.transactionId || booking.payment?.paymentId || booking.payment?.attemptId || '—'}
              </dd>
            </div>
            {booking.payment?.orderId && (
              <div>
                <dt className="text-xs text-elara-muted">Razorpay order ID</dt>
                <dd className="break-all font-mono text-xs">{booking.payment.orderId}</dd>
              </div>
            )}
            <div>
              <dt className="text-xs text-elara-muted">Total refunded</dt>
              <dd>{formatCurrency(Math.round(refundedPaise / 100), booking.currency)}</dd>
            </div>
            <div>
              <dt className="text-xs text-elara-muted">Remaining refundable</dt>
              <dd>{formatCurrency(Math.max(0, Math.round((capturedPaise - refundedPaise) / 100)), booking.currency)}</dd>
            </div>
          </dl>
          {booking.cancellation && (
            <div className="mt-4 border-t border-elara-forest/15 pt-3 text-xs text-elara-muted">
              Cancelled on {formatDateTimeDDMMYYYY(booking.cancellation.at)} • Reason: {booking.cancellation.reason}
            </div>
          )}
        </section>
      </div>

      <BookingTimeline events={booking.auditTimeline} booking={booking} />

      <ConfirmActionDialog
        open={Boolean(dialog)}
        title={
          dialog === 'check-in'
            ? 'Confirm guest check-in'
            : dialog === 'check-out'
              ? 'Confirm guest check-out'
              : dialog === 'cancel'
                ? 'Cancel booking'
                : 'Issue refund'
        }
        description={
          dialog === 'refund'
            ? 'Refunds are idempotent and tracked against the captured payment amount.'
            : dialog === 'cancel'
              ? 'Cancellation preserves the booking record and releases eligible room-night reservations.'
              : 'This records an operational timestamp and audit log entry.'
        }
        confirmLabel={
          dialog === 'check-in'
            ? 'Check in'
            : dialog === 'check-out'
              ? 'Check out'
              : dialog === 'cancel'
                ? 'Confirm cancel'
                : 'Process refund'
        }
        busy={busy}
        onCancel={() => setDialog(null)}
        onConfirm={handleConfirm}
      >
        {(dialog === 'check-in' || dialog === 'check-out') && (
          <label className="flex items-center gap-2 text-sm text-elara-dark">
            <input
              type="checkbox"
              checked={overrideCheck}
              onChange={(e) => setOverrideCheck(e.target.checked)}
            />
            <span>{dialog === 'check-in' ? 'Early check-in override' : 'Early check-out override'}</span>
          </label>
        )}

        {dialog === 'refund' && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-xs text-elara-muted">Refund amount (INR)</span>
            <input
              type="number"
              min="1"
              value={refundAmountInr}
              onChange={(e) => setRefundAmountInr(e.target.value)}
              className="h-10 rounded-sm border border-elara-forest/20 px-3"
            />
          </label>
        )}

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs text-elara-muted">
            {dialog === 'refund' || dialog === 'cancel' || overrideCheck ? 'Reason (required)' : 'Operational note (optional)'}
          </span>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="rounded-sm border border-elara-forest/20 p-2 text-sm"
          />
        </label>
        {actionError && <p role="alert" className="text-xs text-red-700">{actionError}</p>}
      </ConfirmActionDialog>
    </div>
  );
}

export default AdminBookingDetailPage;
