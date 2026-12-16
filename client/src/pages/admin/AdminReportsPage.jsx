import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DataTable from '../../components/admin/DataTable.jsx';
import DateRangeFilter from '../../components/admin/DateRangeFilter.jsx';
import EmptyState from '../../components/admin/EmptyState.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';
import { getAdminRevenueReport, getAdminRooms } from '../../services/api/adminService.js';
import { formatCurrency, formatDateDDMMYYYY, getTodayISODate } from '../../utils/formatters.js';

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function AdminReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const todayUtc = getTodayISODate();
  const from = searchParams.get('from') || addDays(todayUtc, -29);
  const to = searchParams.get('to') || addDays(todayUtc, 1);
  const groupBy = searchParams.get('groupBy') || 'day';
  const roomId = searchParams.get('roomId') || '';

  const [report, setReport] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const updateParams = (updates) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    setSearchParams(next);
  };

  useEffect(() => {
    getAdminRooms().then((r) => setRooms(r || [])).catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getAdminRevenueReport({
        from,
        to,
        groupBy,
        ...(roomId ? { roomId } : {}),
      });
      setReport(data);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Unable to load revenue report.');
    } finally {
      setLoading(false);
    }
  }, [from, to, groupBy, roomId]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const columns = [
    {
      key: 'key',
      label: `Group (${groupBy})`,
      render: (row) => groupBy === 'day' ? formatDateDDMMYYYY(row.key) : row.key,
    },
    { key: 'bookingsCount', label: 'Bookings' },
    { key: 'nightsCount', label: 'Nights' },
    {
      key: 'grossBookedPaise',
      label: 'Gross booked',
      render: (row) => formatCurrency(Math.round(row.grossBookedPaise / 100), 'INR'),
    },
    {
      key: 'capturedRevenuePaise',
      label: 'Captured',
      render: (row) => formatCurrency(Math.round(row.capturedRevenuePaise / 100), 'INR'),
    },
    {
      key: 'refundedAmountPaise',
      label: 'Refunded',
      render: (row) => formatCurrency(Math.round(row.refundedAmountPaise / 100), 'INR'),
    },
    {
      key: 'netRevenuePaise',
      label: 'Net revenue',
      render: (row) => (
        <span className="font-medium">
          {formatCurrency(Math.round(row.netRevenuePaise / 100), 'INR')}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="font-ui text-sm font-medium text-elara-gold">Financial reporting (Asia/Kolkata)</p>
        <h2 className="font-display text-3xl text-elara-dark">Revenue report</h2>
      </div>

      <section aria-label="Revenue report filters" className="flex flex-wrap items-end gap-4 rounded-xl border elara-hairline bg-white p-4 shadow-card">
        <DateRangeFilter
          from={from}
          to={to}
          fromLabel="Check-in from"
          toLabel="Check-in to (exclusive)"
          onFromChange={(val) => updateParams({ from: val })}
          onToChange={(val) => updateParams({ to: val })}
        />
        <label className="flex flex-col gap-1">
          <span className="font-ui text-xs font-medium text-elara-muted">Group by</span>
          <select
            value={groupBy}
            onChange={(e) => updateParams({ groupBy: e.target.value })}
            className="h-10 rounded-lg border border-elara-forest/20 bg-white px-3 text-sm"
          >
            <option value="day">Day</option>
            <option value="week">Week</option>
            <option value="month">Month</option>
            <option value="room">Room</option>
            <option value="category">Room category</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-ui text-xs font-medium text-elara-muted">Room</span>
          <select
            value={roomId}
            onChange={(e) => updateParams({ roomId: e.target.value })}
            className="h-10 rounded-lg border border-elara-forest/20 bg-white px-3 text-sm"
          >
            <option value="">All rooms</option>
            {rooms.map((r) => (
              <option key={r.roomId} value={r.roomId}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      {error && <ErrorState message={error} onRetry={loadReport} />}

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : report ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <article className="rounded-xl border border-b-2 elara-hairline border-b-elara-gold bg-white p-5 shadow-card">
              <p className="text-xs text-elara-muted">Gross booked</p>
              <p className="mt-2 font-display text-3xl text-elara-dark">
                {formatCurrency(report.summary.grossBookedInr, 'INR')}
              </p>
            </article>
            <article className="rounded-xl border border-b-2 elara-hairline border-b-elara-gold bg-white p-5 shadow-card">
              <p className="text-xs text-elara-muted">Captured revenue</p>
              <p className="mt-2 font-display text-3xl text-elara-dark">
                {formatCurrency(report.summary.capturedRevenueInr, 'INR')}
              </p>
            </article>
            <article className="rounded-xl border border-b-2 elara-hairline border-b-elara-gold bg-white p-5 shadow-card">
              <p className="text-xs text-elara-muted">Refunded</p>
              <p className="mt-2 font-display text-3xl text-elara-dark">
                {formatCurrency(report.summary.refundedAmountInr, 'INR')}
              </p>
            </article>
            <article className="rounded-xl border border-b-2 elara-hairline border-b-elara-forest bg-white p-5 shadow-card">
              <p className="text-xs text-elara-muted">Net revenue</p>
              <p className="mt-2 font-display text-3xl text-elara-forest">
                {formatCurrency(report.summary.netRevenueInr, 'INR')}
              </p>
            </article>
          </div>

          <DataTable
            columns={columns}
            rows={report.groups}
            rowKey="key"
            emptyState={<EmptyState title="No revenue data in range" message="Try widening the date range." />}
          />

          <section className="border elara-hairline bg-white p-4 text-xs text-elara-muted">
            <p className="font-medium text-elara-dark">Accounting rules</p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>{report.rules.grossBooked}</li>
              <li>{report.rules.capturedRevenue}</li>
              <li>{report.rules.refundedAmount}</li>
              <li>{report.rules.netRevenue}</li>
            </ul>
          </section>
        </>
      ) : null}
    </div>
  );
}

export default AdminReportsPage;
