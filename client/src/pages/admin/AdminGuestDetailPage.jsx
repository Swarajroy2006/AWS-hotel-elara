import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  ProhibitIcon,
  ShieldCheckIcon,
} from '@phosphor-icons/react';
import Button from '../../components/common/Button.jsx';
import BookingTimeline from '../../components/admin/BookingTimeline.jsx';
import ConfirmActionDialog from '../../components/admin/ConfirmActionDialog.jsx';
import DataTable from '../../components/admin/DataTable.jsx';
import EmptyState from '../../components/admin/EmptyState.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';
import StatusBadge from '../../components/admin/StatusBadge.jsx';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  getAdminGuestDetail,
  updateAdminGuestStatus,
  updateAdminUserRole,
} from '../../services/api/adminService.js';
import { formatCurrency, formatDateDDMMYYYY } from '../../utils/formatters.js';

function AdminGuestDetailPage() {
  const { userId } = useParams();
  const { user: currentAdmin } = useAuth();
  const [guest, setGuest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const loadGuest = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getAdminGuestDetail(userId);
      setGuest(data);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Unable to load guest detail.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadGuest();
  }, [loadGuest]);

  const handleConfirm = async () => {
    if (!guest || !dialog) return;
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      if (dialog.type === 'status') {
        const updated = await updateAdminGuestStatus(guest.userId, {
          accountStatus: dialog.nextValue,
          reason,
        });
        setGuest(updated);
        setNotice(`Account status updated to ${dialog.nextValue}.`);
      } else if (dialog.type === 'role') {
        await updateAdminUserRole(guest.userId, dialog.nextValue);
        await loadGuest();
        setNotice(`Account role updated to ${dialog.nextValue}.`);
      }
      setDialog(null);
      setReason('');
    } catch (requestError) {
      setActionError(requestError.response?.data?.error?.message || 'Account update failed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={8} />;
  if (error) return <ErrorState message={error} onRetry={loadGuest} />;
  if (!guest) return null;

  const isSelf = currentAdmin?.userId === guest.userId;

  const bookingColumns = [
    {
      key: 'bookingId',
      label: 'Booking',
      render: (row) => (
        <Link to={ROUTES.getAdminBookingDetail(row.bookingId)} className="text-elara-forest hover:underline">
          {row.bookingId.slice(0, 12)}…
        </Link>
      ),
    },
    { key: 'roomName', label: 'Room' },
    { key: 'dates', label: 'Stay', render: (row) => `${formatDateDDMMYYYY(row.checkIn)} → ${formatDateDDMMYYYY(row.checkOut)}` },
    { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'totalPrice',
      label: 'Amount',
      render: (row) => formatCurrency(row.totalPrice, row.currency),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to={ROUTES.ADMIN_GUESTS} className="inline-flex items-center gap-1.5 font-ui text-xs font-medium text-elara-forest hover:underline">
            <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to guests</span>
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h2 className="font-display text-3xl text-elara-dark">
              {[guest.firstName, guest.lastName].filter(Boolean).join(' ') || guest.userId}
            </h2>
            <StatusBadge status={guest.role} />
            <StatusBadge status={guest.accountStatus} />
          </div>
          <p className="mt-1 text-xs text-elara-muted">User ID: {guest.userId}</p>
        </div>

        {!isSelf && (
          <div className="flex flex-wrap gap-2">
            {guest.accountStatus !== 'ACTIVE' && (
              <Button type="button" size="sm" onClick={() => setDialog({ type: 'status', nextValue: 'ACTIVE' })}>
                <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
                Activate account
              </Button>
            )}
            {guest.accountStatus === 'ACTIVE' && (
              <Button type="button" variant="outline" size="sm" onClick={() => setDialog({ type: 'status', nextValue: 'SUSPENDED' })}>
                <ProhibitIcon className="h-4 w-4" aria-hidden="true" />
                Suspend account
              </Button>
            )}
            {guest.role === 'GUEST' && (
              <Button type="button" variant="outline" size="sm" onClick={() => setDialog({ type: 'role', nextValue: 'ADMIN' })}>
                <ShieldCheckIcon className="h-4 w-4" aria-hidden="true" />
                Promote to admin
              </Button>
            )}
          </div>
        )}
      </div>

      {notice && <p role="status" className="border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
      {actionError && <p role="alert" className="border border-red-300 bg-red-50 p-3 text-sm text-red-900">{actionError}</p>}

      <section className="grid gap-4 rounded-xl border elara-hairline bg-white p-6 text-sm shadow-card sm:grid-cols-3">
        <div>
          <p className="text-xs text-elara-muted">Email</p>
          <p>{guest.email || '—'} ({guest.emailVerified ? 'Verified' : 'Unverified'})</p>
        </div>
        <div>
          <p className="text-xs text-elara-muted">Phone</p>
          <p>{guest.phoneNumber || '—'} ({guest.phoneVerified ? 'Verified' : 'Unverified'})</p>
        </div>
        <div>
          <p className="text-xs text-elara-muted">Total captured spend</p>
          <p className="font-medium">{formatCurrency(guest.totalCapturedSpendInr || 0, 'INR')} ({guest.bookingCount} bookings)</p>
        </div>
      </section>

      <DataTable
        columns={bookingColumns}
        rows={guest.bookings || []}
        rowKey="bookingId"
        emptyState={<EmptyState title="No bookings yet" message="This guest has not created any bookings." />}
      />

      <BookingTimeline events={guest.auditTimeline || []} />

      <ConfirmActionDialog
        open={Boolean(dialog)}
        title="Confirm account change"
        description={`Update account ${dialog?.type === 'role' ? 'role' : 'status'} to ${dialog?.nextValue}?`}
        busy={busy}
        onCancel={() => setDialog(null)}
        onConfirm={handleConfirm}
      >
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs text-elara-muted">Reason (optional)</span>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="rounded-sm border border-elara-forest/20 p-2 text-sm"
          />
        </label>
      </ConfirmActionDialog>
    </div>
  );
}

export default AdminGuestDetailPage;
