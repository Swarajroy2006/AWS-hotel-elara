import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DataTable from '../../components/admin/DataTable.jsx';
import DateRangeFilter from '../../components/admin/DateRangeFilter.jsx';
import EmptyState from '../../components/admin/EmptyState.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';
import PaginationControls from '../../components/admin/PaginationControls.jsx';
import { getAdminAuditLogs } from '../../services/api/adminService.js';
import { formatDateTimeDDMMYYYY } from '../../utils/formatters.js';

function AdminAuditLogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState({ limit: 25, hasNextPage: false, nextCursor: null });
  const [cursorHistory, setCursorHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const entityType = searchParams.get('entityType') || '';
  const action = searchParams.get('action') || '';
  const actorUserId = searchParams.get('actorUserId') || '';
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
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

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getAdminAuditLogs({
        ...(entityType ? { entityType } : {}),
        ...(action ? { action } : {}),
        ...(actorUserId ? { actorUserId } : {}),
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        limit,
        ...(cursor ? { cursor } : {}),
      });
      setLogs(data.logs || []);
      setPage(data.page || { limit, hasNextPage: false, nextCursor: null });
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [entityType, action, actorUserId, from, to, limit, cursor]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const columns = [
    {
      key: 'createdAt',
      label: 'Timestamp',
      render: (row) => (
        <span className="whitespace-nowrap text-xs">
          {formatDateTimeDDMMYYYY(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'action',
      label: 'Action',
      render: (row) => (
        <span className="font-ui text-xs uppercase tracking-[0.08em] text-elara-dark">
          {String(row.action || '').replaceAll('_', ' ')}
        </span>
      ),
    },
    {
      key: 'entity',
      label: 'Entity',
      render: (row) => `${row.entityType} • ${row.entityId}`,
    },
    {
      key: 'actor',
      label: 'Actor',
      render: (row) => row.actorEmail || row.actorUserId || 'SYSTEM',
    },
    {
      key: 'reason',
      label: 'Reason',
      render: (row) => row.reason || '—',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="font-ui text-sm font-medium text-elara-gold">Compliance & history</p>
        <h2 className="font-display text-3xl text-elara-dark">Audit logs</h2>
      </div>

      <section aria-label="Audit log filters" className="grid gap-3 rounded-xl border elara-hairline bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="font-ui text-xs font-medium text-elara-muted">Entity type</span>
          <select
            value={entityType}
            onChange={(e) => updateParams({ entityType: e.target.value })}
            className="h-10 rounded-lg border border-elara-forest/20 bg-white px-3 text-sm"
          >
            <option value="">All entities</option>
            <option value="BOOKING">Booking</option>
            <option value="ROOM">Room</option>
            <option value="USER">User</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-ui text-xs font-medium text-elara-muted">Actor user ID</span>
          <input
            type="text"
            placeholder="Filter by actor ID"
            value={actorUserId}
            onChange={(e) => updateParams({ actorUserId: e.target.value })}
            className="h-10 rounded-lg border border-elara-forest/20 px-3 text-sm"
          />
        </label>
        <div className="sm:col-span-2">
          <DateRangeFilter
            from={from}
            to={to}
            onFromChange={(val) => updateParams({ from: val })}
            onToChange={(val) => updateParams({ to: val })}
          />
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={loadLogs} />}

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={logs}
            rowKey="auditId"
            emptyState={<EmptyState title="No audit events found" message="Try adjusting the entity or date filters." />}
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
            itemCount={logs.length}
          />
        </>
      )}
    </div>
  );
}

export default AdminAuditLogsPage;
