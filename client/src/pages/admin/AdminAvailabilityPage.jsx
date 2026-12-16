import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeftIcon, ArrowRightIcon, CalendarBlankIcon } from '@phosphor-icons/react';
import Button from '../../components/common/Button.jsx';
import DateRangeFilter from '../../components/admin/DateRangeFilter.jsx';
import EmptyState from '../../components/admin/EmptyState.jsx';
import ErrorState from '../../components/admin/ErrorState.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';
import { ROUTES } from '../../constants/routes.js';
import { getAdminAvailability, getAdminRooms } from '../../services/api/adminService.js';
import { formatDateDDMMYYYY, getTodayISODate } from '../../utils/formatters.js';

const CELL_STYLES = {
  AVAILABLE: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  HELD: 'border-amber-300 bg-amber-50 text-amber-900',
  CONFIRMED: 'border-elara-forest/30 bg-elara-forest/10 text-elara-dark',
  CHECKED_IN: 'border-sky-300 bg-sky-50 text-sky-900',
  RELEASED: 'border-stone-200 bg-stone-50 text-stone-600',
};

const CELL_SHORT = {
  AVAILABLE: 'AV',
  HELD: 'HD',
  CONFIRMED: 'CF',
  CHECKED_IN: 'IN',
  RELEASED: 'RL',
};

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function AdminAvailabilityPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const todayUtc = getTodayISODate();
  const from = searchParams.get('from') || todayUtc;
  const to = searchParams.get('to') || addDays(from, 14);
  const roomId = searchParams.get('roomId') || '';

  const [data, setData] = useState({ range: { nights: [] }, rooms: [] });
  const [allRooms, setAllRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCell, setSelectedCell] = useState(null);

  const updateParams = (updates) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    setSearchParams(next);
  };

  useEffect(() => {
    getAdminRooms().then((r) => setAllRooms(r || [])).catch(() => {});
  }, []);

  const loadAvailability = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getAdminAvailability({ from, to, ...(roomId ? { roomId } : {}) });
      setData(res);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Unable to load availability calendar.');
    } finally {
      setLoading(false);
    }
  }, [from, to, roomId]);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  const shiftRange = (days) => {
    updateParams({ from: addDays(from, days), to: addDays(to, days) });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-ui text-sm font-medium text-elara-gold">Inventory calendar (Asia/Kolkata)</p>
          <h2 className="font-display text-3xl text-elara-dark">Room availability</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => shiftRange(-7)}>
            <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Prev 7 days
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => updateParams({ from: todayUtc, to: addDays(todayUtc, 14) })}
          >
            <CalendarBlankIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Today
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => shiftRange(7)}>
            Next 7 days
            <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <section aria-label="Availability filters" className="flex flex-wrap items-end gap-4 rounded-xl border elara-hairline bg-white p-4 shadow-card">
        <DateRangeFilter
          from={from}
          to={to}
          fromLabel="From (inclusive)"
          toLabel="To (exclusive)"
          onFromChange={(val) => updateParams({ from: val })}
          onToChange={(val) => updateParams({ to: val })}
        />
        <label className="flex flex-col gap-1">
          <span className="font-ui text-xs font-medium text-elara-muted">Room</span>
          <select
            value={roomId}
            onChange={(e) => updateParams({ roomId: e.target.value })}
            className="h-10 rounded-lg border border-elara-forest/20 bg-white px-3 text-sm"
          >
            <option value="">All active rooms</option>
            {allRooms.map((r) => (
              <option key={r.roomId} value={r.roomId}>
                {r.name}
              </option>
            ))}
          </select>
        </label>

        <div className="ml-auto flex flex-wrap gap-2 text-xs">
          {Object.entries(CELL_SHORT).map(([status, code]) => (
            <span key={status} className={`inline-flex items-center gap-1 rounded-sm border px-2 py-1 ${CELL_STYLES[status]}`}>
              <strong>{code}</strong> {status.replaceAll('_', ' ')}
            </span>
          ))}
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={loadAvailability} />}

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : data.rooms.length === 0 ? (
        <EmptyState title="No rooms to display" message="Adjust the room filter or date range." />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-xl border elara-hairline bg-white shadow-card md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-elara-forest/15 bg-elara-ivory/60">
                  <th scope="col" className="sticky left-0 bg-elara-ivory px-3 py-2 font-ui text-[10px] uppercase tracking-[0.12em]">
                    Room
                  </th>
                  {data.range.nights.map((date) => (
                    <th
                      key={date}
                      scope="col"
                      className={`px-2 py-2 text-center font-ui text-[10px] ${
                        date === todayUtc ? 'bg-elara-gold/20 text-elara-dark font-semibold' : 'text-elara-muted'
                      }`}
                    >
                      {formatDateDDMMYYYY(date)}
                      {date === todayUtc && <span className="block text-[9px] text-elara-forest">TODAY</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-elara-forest/10">
                {data.rooms.map((room) => (
                  <tr key={room.roomId}>
                    <th scope="row" className="sticky left-0 bg-white px-3 py-2 font-medium text-elara-dark">
                      {room.name}
                    </th>
                    {room.cells.map((cell) => (
                      <td key={cell.date} className="p-1 text-center">
                        {cell.bookingId ? (
                          <Link
                            to={ROUTES.getAdminBookingDetail(cell.bookingId)}
                            onFocus={() => setSelectedCell({ roomName: room.name, ...cell })}
                            onMouseEnter={() => setSelectedCell({ roomName: room.name, ...cell })}
                            title={`${room.name} • ${formatDateDDMMYYYY(cell.date)} • ${cell.status} (${cell.guestName || cell.bookingId})`}
                            className={`block rounded-sm border px-1.5 py-1.5 font-ui text-[10px] font-medium hover:ring-1 hover:ring-elara-forest ${CELL_STYLES[cell.status] || ''}`}
                          >
                            {CELL_SHORT[cell.status] || cell.status}
                          </Link>
                        ) : (
                          <span
                            tabIndex={0}
                            onFocus={() => setSelectedCell({ roomName: room.name, ...cell })}
                            onMouseEnter={() => setSelectedCell({ roomName: room.name, ...cell })}
                            className={`block rounded-sm border px-1.5 py-1.5 font-ui text-[10px] ${CELL_STYLES[cell.status] || ''}`}
                          >
                            {CELL_SHORT[cell.status] || cell.status}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {data.rooms.map((room) => (
              <article key={room.roomId} className="border elara-hairline bg-white p-4">
                <h3 className="font-display text-xl text-elara-dark">{room.name}</h3>
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  {room.cells.map((cell) => (
                    <div key={cell.date} className={`rounded-sm border p-2 ${CELL_STYLES[cell.status] || ''}`}>
                      <p className="font-medium">{formatDateDDMMYYYY(cell.date)}</p>
                      <p className="text-[10px]">{cell.status}</p>
                      {cell.bookingId && (
                        <Link to={ROUTES.getAdminBookingDetail(cell.bookingId)} className="underline">
                          View
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>

          {selectedCell && (
            <div className="border elara-hairline bg-white p-4 text-sm">
              <p className="font-medium text-elara-dark">
                {selectedCell.roomName} — {selectedCell.date} ({selectedCell.status})
              </p>
              {selectedCell.bookingId && (
                <p className="mt-1 text-xs text-elara-muted">
                  Guest: {selectedCell.guestName || '—'} •{' '}
                  <Link to={ROUTES.getAdminBookingDetail(selectedCell.bookingId)} className="text-elara-forest underline">
                    Open booking {selectedCell.bookingId}
                  </Link>
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default AdminAvailabilityPage;
