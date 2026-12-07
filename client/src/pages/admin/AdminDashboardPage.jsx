import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BedIcon,
  CalendarCheckIcon,
  CurrencyCircleDollarIcon,
  UsersIcon,
} from '@phosphor-icons/react';
import Button from '../../components/common/Button.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';
import { ROUTES } from '../../constants/routes.js';
import { getAdminDashboard } from '../../services/api/adminService.js';

const LEGACY_VIEW_REDIRECTS = {
  rooms: ROUTES.ADMIN_ROOMS,
  payments: ROUTES.ADMIN_PAYMENTS,
  bookings: ROUTES.ADMIN_BOOKINGS,
};

const dateLabel = (value) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${value}T00:00:00.000Z`)
  );

function Stat({ icon: Icon, label, value, note }) {
  return (
    <article className="rounded-xl border elara-hairline bg-white p-5 shadow-card sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-elara-muted">{label}</p>
          <p className="mt-2.5 font-display text-4xl text-elara-dark">{value}</p>
          <p className="mt-1 text-xs text-elara-muted">{note}</p>
        </div>
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-elara-ivory text-elara-forest">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}

function AdminDashboardPage() {
  const [searchParams] = useSearchParams();
  const legacyRedirect = LEGACY_VIEW_REDIRECTS[searchParams.get('view')];
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const dashboard = await getAdminDashboard();
      setStats(dashboard);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Dashboard data could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!legacyRedirect) {
      loadOverview();
    }
  }, [legacyRedirect, loadOverview]);

  if (legacyRedirect) {
    return <Navigate to={legacyRedirect} replace />;
  }

  return (
    <div className="max-w-7xl space-y-8">
      <header className="flex flex-col justify-between gap-5 border-b elara-hairline pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="elara-eyebrow">Hotel operations</p>
          <h2 className="mt-2 font-display text-4xl text-elara-dark">Management overview</h2>
        </div>
        <Button to={ROUTES.HOME} variant="outline" size="sm">
          View hotel website
          <ArrowUpRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </header>

      {error && (
        <div role="alert" className="flex items-start justify-between gap-4 rounded-sm border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss error" className="font-medium underline">Dismiss</button>
        </div>
      )}

      {loading ? (
        <div className="space-y-6" aria-busy="true">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="rounded-xl border elara-hairline bg-white p-5 shadow-card sm:p-6">
                <div className="h-4 w-24 animate-pulse rounded bg-elara-cream/80 motion-reduce:animate-none" />
                <div className="mt-3 h-9 w-16 animate-pulse rounded bg-elara-ivory motion-reduce:animate-none" />
                <div className="mt-2 h-3 w-32 animate-pulse rounded bg-elara-ivory/80 motion-reduce:animate-none" />
              </div>
            ))}
          </div>
          <LoadingSkeleton rows={4} label="Loading live hotel data…" />
        </div>
      ) : (
        <section className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={BedIcon} label="Rooms in service" value={stats?.totalRooms ?? 0} note={`${stats?.availableRooms ?? 0} available today`} />
            <Stat icon={UsersIcon} label="Occupied today" value={stats?.occupiedRooms ?? 0} note="Based on confirmed stays" />
            <Stat icon={CalendarCheckIcon} label="All bookings" value={stats?.totalBookings ?? 0} note={`${stats?.confirmedBookings ?? 0} confirmed`} />
            <Stat
              icon={CurrencyCircleDollarIcon}
              label="Payments"
              value={stats?.paymentConfigured ? 'Test mode' : 'Setup required'}
              note="Test-only · no real charges"
            />
          </div>

          <section className="rounded-xl border elara-hairline bg-white p-6 shadow-card sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b elara-hairline pb-4">
              <div>
                <h3 className="font-display text-2xl text-elara-dark">Recent bookings</h3>
                <p className="mt-1 text-sm text-elara-muted">
                  {stats?.confirmedBookings ?? 0} confirmed · {stats?.pendingBookings ?? 0} pending ·{' '}
                  {stats?.cancelledBookings ?? 0} cancelled · {stats?.completedBookings ?? 0} completed
                </p>
              </div>
              <Link to={ROUTES.ADMIN_BOOKINGS} className="inline-flex items-center gap-1.5 text-sm font-medium text-elara-forest hover:underline">
                <span>Manage bookings</span>
                <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            {stats?.recentBookings?.length ? (
              <div className="divide-y elara-hairline">
                {stats.recentBookings.map((booking) => (
                  <div key={booking.bookingId} className="grid gap-2 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                    <div>
                      <p className="font-medium text-elara-dark">{booking.roomName}</p>
                      <p className="mt-1 text-sm text-elara-muted">
                        {booking.guest?.firstName} {booking.guest?.lastName} · {dateLabel(booking.checkIn)} – {dateLabel(booking.checkOut)}
                      </p>
                      <p className="mt-1 text-xs text-elara-muted">
                        Payment: {booking.paymentStatus?.toLowerCase() || 'not applicable'} · demo only
                      </p>
                    </div>
                    <span className="text-sm text-elara-forest">{booking.status.toLowerCase()}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-8 text-sm text-elara-muted">No bookings have been made yet.</p>
            )}
          </section>
        </section>
      )}
    </div>
  );
}

export default AdminDashboardPage;
