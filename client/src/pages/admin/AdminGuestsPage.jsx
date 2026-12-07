import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EyeIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import DataTable from '../../components/admin/DataTable.jsx';
import EmptyState from '../../components/admin/EmptyState.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';
import PaginationControls from '../../components/admin/PaginationControls.jsx';
import StatusBadge from '../../components/admin/StatusBadge.jsx';
import { ROUTES } from '../../constants/routes.js';
import { getAdminGuests } from '../../services/api/adminService.js';
import { formatCurrency } from '../../utils/formatters.js';

function AdminGuestsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [guests, setGuests] = useState([]);
  const [page, setPage] = useState({ limit: 25, hasNextPage: false, nextCursor: null });
  const [cursorHistory, setCursorHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const search = searchParams.get('search') || '';
  const role = searchParams.get('role') || '';
  const accountStatus = searchParams.get('accountStatus') || '';
  const sortBy = searchParams.get('sortBy') || 'createdAt';
  const sortDirection = searchParams.get('sortDirection') || 'desc';
  const limit = Number(searchParams.get('limit') || 25);
  const cursor = searchParams.get('cursor') || '';

  const updateParams = (updates, { resetCursor = true } = {}) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (!v) next.delete(k);
      else next.set(k, String(v));
    }
    if (resetCursor) {
      next.delete('cursor');
      setCursorHistory([]);
    }
    setSearchParams(next);
  };

  const loadGuests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getAdminGuests({
        ...(search ? { search } : {}),
        ...(role ? { role } : {}),
        ...(accountStatus ? { accountStatus } : {}),
        sortBy,
        sortDirection,
        limit,
        ...(cursor ? { cursor } : {}),
      });
      setGuests(data.guests || []);
      setPage(data.page || { limit, hasNextPage: false, nextCursor: null });
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Unable to load guests.');
    } finally {
      setLoading(false);
    }
  }, [search, role, accountStatus, sortBy, sortDirection, limit, cursor]);

  useEffect(() => {
    loadGuests();
  }, [loadGuests]);

  const columns = [
    {
      key: 'name',
      label: 'Guest',
      render: (row) => (
        <div>
          <Link to={ROUTES.getAdminGuestDetail(row.userId)} className="font-medium text-elara-forest hover:underline">
            {[row.firstName, row.lastName].filter(Boolean).join(' ') || row.userId}
          </Link>
          <p className="text-xs text-elara-muted">{row.email || row.phoneNumber || '—'}</p>
        </div>
      ),
    },
    { key: 'role', label: 'Role', render: (row) => <StatusBadge status={row.role} /> },
    { key: 'accountStatus', label: 'Status', render: (row) => <StatusBadge status={row.accountStatus} /> },
    { key: 'bookingCount', label: 'Bookings' },
    {
      key: 'totalCapturedSpendInr',
      label: 'Captured spend',
      render: (row) => formatCurrency(row.totalCapturedSpendInr || 0, 'INR'),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <Link
          to={ROUTES.getAdminGuestDetail(row.userId)}
          className="inline-flex items-center gap-1.5 rounded-lg border elara-hairline bg-white px-3 py-1.5 font-ui text-xs font-medium text-elara-forest transition-colors hover:border-elara-forest/30 hover:bg-elara-ivory"
        >
          <EyeIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Details</span>
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="font-ui text-sm font-medium text-elara-gold">Directory</p>
        <h2 className="font-display text-3xl text-elara-dark">Guests & accounts</h2>
      </div>

      <section aria-label="Guest filters" className="grid gap-3 rounded-xl border elara-hairline bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="font-ui text-xs font-medium text-elara-muted">Search</span>
          <div className="relative">
            <MagnifyingGlassIcon
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-elara-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder="Name, email, phone, or user ID"
              value={search}
              onChange={(e) => updateParams({ search: e.target.value })}
              className="h-10 w-full rounded-lg border border-elara-forest/20 pl-9 pr-3 text-sm"
            />
          </div>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-ui text-xs font-medium text-elara-muted">Role</span>
          <select
            value={role}
            onChange={(e) => updateParams({ role: e.target.value })}
            className="h-10 rounded-lg border border-elara-forest/20 bg-white px-3 text-sm"
          >
            <option value="">All roles</option>
            <option value="GUEST">Guest</option>
            <option value="ADMIN">Admin</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-ui text-xs font-medium text-elara-muted">Account status</span>
          <select
            value={accountStatus}
            onChange={(e) => updateParams({ accountStatus: e.target.value })}
            className="h-10 rounded-lg border border-elara-forest/20 bg-white px-3 text-sm"
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="PENDING_VERIFICATION">Pending verification</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="DISABLED">Disabled</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-ui text-xs font-medium text-elara-muted">Sort by</span>
          <select
            value={sortBy}
            onChange={(e) => updateParams({ sortBy: e.target.value })}
            className="h-10 rounded-lg border border-elara-forest/20 bg-white px-3 text-sm"
          >
            <option value="createdAt">Joined date</option>
            <option value="name">Name</option>
            <option value="email">Email</option>
          </select>
        </label>
      </section>

      {error && <ErrorState message={error} onRetry={loadGuests} />}

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={guests}
            rowKey="userId"
            emptyState={<EmptyState title="No guests found" message="Try adjusting your search or status filter." />}
          />
          <PaginationControls
            hasPrevPage={cursorHistory.length > 0}
            hasNextPage={Boolean(page.hasNextPage)}
            onPrev={() => {
              const prev = [...cursorHistory];
              const prevCursor = prev.pop() ?? '';
              setCursorHistory(prev);
              updateParams({ cursor: prevCursor || null }, { resetCursor: false });
            }}
            onNext={() => {
              if (!page.nextCursor) return;
              setCursorHistory((prev) => [...prev, cursor]);
              updateParams({ cursor: page.nextCursor }, { resetCursor: false });
            }}
            limit={limit}
            onLimitChange={(nextLimit) => updateParams({ limit: nextLimit })}
            itemCount={guests.length}
          />
        </>
      )}
    </div>
  );
}

export default AdminGuestsPage;
