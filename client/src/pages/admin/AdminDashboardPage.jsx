import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BedDouble, CalendarCheck, CircleDollarSign, Users } from 'lucide-react';
import Button from '../../components/common/Button.jsx';
import ConfirmActionDialog from '../../components/admin/ConfirmActionDialog.jsx';
import AdminTestPaymentPanel from './AdminTestPaymentPanel.jsx';
import { ROUTES } from '../../constants/routes.js';
import {
  deleteAdminRoomImage,
  getAdminBookings,
  getAdminDashboard,
  getAdminRooms,
  saveAdminRoom,
  setAdminRoomStatus,
  updateAdminBookingStatus,
  uploadAdminRoomImage,
} from '../../services/api/adminService.js';
import AssetImage from '../../components/common/AssetImage.jsx';
import { formatCurrency } from '../../utils/formatters.js';

const EMPTY_ROOM = {
  name: '',
  category: '',
  tagline: '',
  description: '',
  pricePerNight: '',
  maxOccupancy: '2',
  bedType: '',
  numberOfBeds: '1',
  roomSizeSqFt: '',
  roomSizeLabel: '',
  floor: '',
  view: '',
  amenities: '',
  features: '',
  featured: false,
};

const dateLabel = (value) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${value}T00:00:00.000Z`)
  );

function Stat({ icon: Icon, label, value, note }) {
  return (
    <article className="border-b-2 border-elara-gold bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-elara-muted">{label}</p>
          <p className="mt-3 font-display text-4xl text-elara-dark">{value}</p>
          <p className="mt-1 text-xs text-elara-muted">{note}</p>
        </div>
        <Icon className="h-5 w-5 text-elara-forest" aria-hidden="true" />
      </div>
    </article>
  );
}

function AdminDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedView = searchParams.get('view');
  const view = ['rooms', 'bookings', 'payments'].includes(requestedView)
    ? requestedView
    : 'overview';
  const [stats, setStats] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editingRoom, setEditingRoom] = useState(null);
  const [roomFormOpen, setRoomFormOpen] = useState(false);
  const [roomForm, setRoomForm] = useState(EMPTY_ROOM);
  const [roomSearch, setRoomSearch] = useState('');
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatus, setBookingStatus] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const setView = (nextView) =>
    setSearchParams(nextView === 'overview' ? {} : { view: nextView });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashboard, inventory] = await Promise.all([getAdminDashboard(), getAdminRooms()]);
      setStats(dashboard);
      setRooms(inventory);
      setEditingRoom((current) =>
        current ? inventory.find((room) => room.roomId === current.roomId) || current : current
      );
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Dashboard data could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBookings = useCallback(async () => {
    try {
      const result = await getAdminBookings({
        ...(bookingStatus ? { status: bookingStatus } : {}),
        ...(dateFrom ? { from: dateFrom } : {}),
        ...(dateTo ? { to: dateTo } : {}),
        ...(bookingSearch ? { search: bookingSearch } : {}),
      });
      setBookings(result);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Bookings could not be loaded.');
    }
  }, [bookingStatus, dateFrom, dateTo, bookingSearch]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (view === 'bookings') loadBookings();
  }, [loadBookings, view]);

  const openNewRoom = () => {
    setEditingRoom(null);
    setRoomForm(EMPTY_ROOM);
    setRoomFormOpen(true);
    setError('');
  };

  const openEditRoom = (room) => {
    setEditingRoom(room);
    setRoomFormOpen(true);
    setRoomForm({
      ...EMPTY_ROOM,
      ...room,
      amenities: room.amenities.join(', '),
      features: room.features.join('\n'),
    });
    setError('');
  };

  const saveRoom = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const payload = {
      name: roomForm.name,
      category: roomForm.category,
      tagline: roomForm.tagline,
      description: roomForm.description,
      pricePerNight: Number(roomForm.pricePerNight),
      maxOccupancy: Number(roomForm.maxOccupancy),
      bedType: roomForm.bedType,
      numberOfBeds: Number(roomForm.numberOfBeds),
      roomSizeSqFt: Number(roomForm.roomSizeSqFt),
      roomSizeLabel: roomForm.roomSizeLabel,
      floor: roomForm.floor,
      view: roomForm.view,
      amenities: roomForm.amenities.split(',').map((item) => item.trim()).filter(Boolean),
      features: roomForm.features.split('\n').map((item) => item.trim()).filter(Boolean),
      featured: Boolean(roomForm.featured),
    };
    try {
      await saveAdminRoom(payload, editingRoom?.roomId);
      setNotice(editingRoom ? 'Room details saved.' : 'Room added to the active inventory.');
      setEditingRoom(null);
      setRoomFormOpen(false);
      await loadOverview();
    } catch (requestError) {
      setError(
        requestError.response?.data?.error?.fields?.map((field) => field.message).join(' ') ||
          requestError.response?.data?.error?.message ||
          'Room details could not be saved.'
      );
    } finally {
      setSaving(false);
    }
  };

  const changeRoomStatus = (room) => {
    const status = room.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE';
    const action = status === 'ARCHIVED' ? 'Archive' : 'Restore';
    setPendingConfirm({
      title: `${action} ${room.name}?`,
      description: 'Existing booking history will be preserved.',
      confirmLabel: action,
      onConfirm: async () => {
        setError('');
        setNotice('');
        try {
          await setAdminRoomStatus(room.roomId, status);
          setNotice(`${room.name} ${status === 'ACTIVE' ? 'restored to' : 'removed from'} active inventory.`);
          await loadOverview();
        } catch (requestError) {
          setError(requestError.response?.data?.error?.message || 'Room could not be archived.');
        }
      },
    });
  };

  const uploadImage = async (roomId, file) => {
    if (!file) return;
    setError('');
    setNotice('');
    try {
      await uploadAdminRoomImage(roomId, file);
      setNotice('Room photograph uploaded.');
      await loadOverview();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Room photograph could not be uploaded.');
    }
  };

  const removeImage = (room, image) => {
    setPendingConfirm({
      title: 'Delete room photograph?',
      description: 'This photograph will be removed from the room gallery.',
      confirmLabel: 'Delete photograph',
      onConfirm: async () => {
        setError('');
        try {
          await deleteAdminRoomImage(room.roomId, image.key);
          setNotice('Room photograph deleted.');
          await loadOverview();
        } catch (requestError) {
          setError(requestError.response?.data?.error?.message || 'Room photograph could not be deleted.');
        }
      },
    });
  };

  const changeBookingStatus = (booking, status) => {
    const action = status === 'CANCELLED' ? 'cancel' : 'mark completed';
    setPendingConfirm({
      title: `${status === 'CANCELLED' ? 'Cancel' : 'Complete'} booking ${booking.bookingId.slice(0, 8)}?`,
      description: `Are you sure you want to ${action} this booking?`,
      confirmLabel: status === 'CANCELLED' ? 'Cancel booking' : 'Mark completed',
      onConfirm: async () => {
        setError('');
        setNotice('');
        try {
          await updateAdminBookingStatus(booking.bookingId, status);
          setNotice(`Booking ${status.toLowerCase()}.`);
          await Promise.all([loadBookings(), loadOverview()]);
        } catch (requestError) {
          setError(requestError.response?.data?.error?.message || 'Booking status could not be updated.');
        }
      },
    });
  };

  const visibleRooms = rooms.filter((room) =>
    `${room.name} ${room.category} ${room.roomId}`.toLowerCase().includes(roomSearch.toLowerCase())
  );

  return (
    <div className="max-w-7xl space-y-8">
      <header className="flex flex-col justify-between gap-5 border-b elara-hairline pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="elara-eyebrow">Hotel operations</p>
          <h1 className="mt-2 font-display text-4xl text-elara-dark">Management overview</h1>
        </div>
        <Button to={ROUTES.HOME} variant="outline" size="sm">View hotel website</Button>
      </header>

      <nav aria-label="Admin sections" className="flex flex-wrap gap-2 border-b elara-hairline pb-4">
        {[
          ['overview', 'Overview'],
          ['rooms', 'Rooms'],
          ['bookings', 'Bookings'],
          ['payments', 'Test payments'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setView(value)}
            aria-current={view === value ? 'page' : undefined}
            className={`border-b-2 px-4 py-2 text-sm ${
              view === value
                ? 'border-elara-gold text-elara-forest'
                : 'border-transparent text-elara-muted hover:text-elara-dark'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {error && (
        <div role="alert" className="flex items-start justify-between gap-4 rounded-sm border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss error" className="font-medium underline">Dismiss</button>
        </div>
      )}
      {notice && (
        <p role="status" className="rounded-sm border border-green-300 bg-green-50 p-4 text-sm text-green-900">
          {notice}
        </p>
      )}

      {loading ? (
        <p role="status" className="py-16 text-center text-sm text-elara-muted">Loading live hotel data…</p>
      ) : view === 'overview' ? (
        <section className="space-y-8">
          <div className="grid gap-px border elara-hairline bg-elara-forest/10 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={BedDouble} label="Rooms in service" value={stats?.totalRooms ?? 0} note={`${stats?.availableRooms ?? 0} available today`} />
            <Stat icon={Users} label="Occupied today" value={stats?.occupiedRooms ?? 0} note="Based on confirmed stays" />
            <Stat icon={CalendarCheck} label="All bookings" value={stats?.totalBookings ?? 0} note={`${stats?.confirmedBookings ?? 0} confirmed`} />
            <Stat
              icon={CircleDollarSign}
              label="Payments"
              value={stats?.paymentConfigured ? 'Test mode' : 'Setup required'}
              note="Test-only · no real charges"
            />
          </div>

          <section className="border elara-hairline bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b elara-hairline pb-4">
              <div>
                <h2 className="font-display text-2xl text-elara-dark">Recent bookings</h2>
                <p className="mt-1 text-sm text-elara-muted">
                  {stats?.confirmedBookings ?? 0} confirmed · {stats?.pendingBookings ?? 0} pending ·{' '}
                  {stats?.cancelledBookings ?? 0} cancelled · {stats?.completedBookings ?? 0} completed
                </p>
              </div>
              <button type="button" onClick={() => setView('bookings')} className="text-sm text-elara-forest underline">
                Manage bookings
              </button>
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
      ) : view === 'rooms' ? (
        <section className="space-y-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-3xl text-elara-dark">Rooms and suites</h2>
              <p className="mt-1 text-sm text-elara-muted">Archived rooms retain their historical bookings.</p>
            </div>
            <Button type="button" onClick={openNewRoom} variant="primary" size="sm">Add a room</Button>
          </div>

          {roomFormOpen ? (
            <form onSubmit={saveRoom} className="grid gap-4 border elara-hairline bg-white p-6 md:grid-cols-2">
              <h3 className="font-display text-2xl text-elara-dark md:col-span-2">
                {editingRoom ? `Edit ${editingRoom.name}` : 'Add a room'}
              </h3>
              {[
                ['name', 'Room name'],
                ['category', 'Category'],
                ['tagline', 'Short description'],
                ['bedType', 'Bed configuration'],
                ['pricePerNight', 'Price per night (INR)', 'number'],
                ['maxOccupancy', 'Guest capacity', 'number'],
                ['numberOfBeds', 'Number of beds', 'number'],
                ['roomSizeSqFt', 'Room size (sq ft)', 'number'],
                ['roomSizeLabel', 'Room size label'],
                ['floor', 'Floor or wing'],
                ['view', 'Room view'],
              ].map(([field, label, type = 'text']) => (
                <label key={field} className="text-sm text-elara-muted">
                  {label}
                  <input
                    type={type}
                    min={type === 'number' ? '1' : undefined}
                    step={field === 'pricePerNight' || field === 'roomSizeSqFt' ? '0.01' : undefined}
                    value={roomForm[field]}
                    onChange={(event) => setRoomForm({ ...roomForm, [field]: event.target.value })}
                    className="mt-1.5 w-full rounded-sm border border-elara-forest/20 px-3 py-2.5 text-elara-dark"
                    required={!['tagline', 'roomSizeLabel', 'floor', 'view'].includes(field)}
                  />
                </label>
              ))}
              <label className="text-sm text-elara-muted md:col-span-2">
                Full description
                <textarea
                  value={roomForm.description}
                  onChange={(event) => setRoomForm({ ...roomForm, description: event.target.value })}
                  rows={3}
                  required
                  className="mt-1.5 w-full rounded-sm border border-elara-forest/20 px-3 py-2.5 text-elara-dark"
                />
              </label>
              <label className="text-sm text-elara-muted">
                Amenities (comma-separated)
                <input
                  value={roomForm.amenities}
                  onChange={(event) => setRoomForm({ ...roomForm, amenities: event.target.value })}
                  className="mt-1.5 w-full rounded-sm border border-elara-forest/20 px-3 py-2.5 text-elara-dark"
                />
              </label>
              <label className="text-sm text-elara-muted">
                Room features (one per line)
                <textarea
                  value={roomForm.features}
                  onChange={(event) => setRoomForm({ ...roomForm, features: event.target.value })}
                  rows={3}
                  className="mt-1.5 w-full rounded-sm border border-elara-forest/20 px-3 py-2.5 text-elara-dark"
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-elara-dark">
                <input
                  type="checkbox"
                  checked={Boolean(roomForm.featured)}
                  onChange={(event) => setRoomForm({ ...roomForm, featured: event.target.checked })}
                />
                Feature this room
              </label>
              <div className="flex gap-3 md:col-span-2">
                <Button type="submit" variant="primary" size="md" disabled={saving}>
                  {saving ? 'Saving…' : 'Save room'}
                </Button>
                <Button type="button" onClick={() => { setEditingRoom(null); setRoomForm(EMPTY_ROOM); setRoomFormOpen(false); }} variant="outline" size="md">
                  Close
                </Button>
              </div>
            </form>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row">
            <label htmlFor="room-search" className="sr-only">Search rooms</label>
            <input id="room-search" value={roomSearch} onChange={(event) => setRoomSearch(event.target.value)} placeholder="Search rooms" className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm sm:max-w-sm" />
            <span className="self-center text-sm text-elara-muted">{visibleRooms.length} rooms</span>
          </div>
          <div className="overflow-x-auto border elara-hairline bg-white">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-elara-ivory text-xs uppercase tracking-wide text-elara-muted">
                <tr>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3">Capacity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y elara-hairline">
                {visibleRooms.map((room) => (
                  <tr key={room.roomId}>
                    <td className="px-4 py-4 font-medium text-elara-dark">{room.name}</td>
                    <td className="px-4 py-4 text-elara-muted">{room.category}</td>
                    <td className="px-4 py-4 text-elara-dark">{formatCurrency(room.pricePerNight)} / night</td>
                    <td className="px-4 py-4 text-elara-muted">{room.maxOccupancy}</td>
                    <td className="px-4 py-4 text-elara-muted">{room.status.toLowerCase()}</td>
                    <td className="space-x-3 px-4 py-4">
                      {room.status === 'ACTIVE' && (
                        <button type="button" onClick={() => openEditRoom(room)} className="text-elara-forest underline">Edit</button>
                      )}
                      <button
                        type="button"
                        onClick={() => changeRoomStatus(room)}
                        className={room.status === 'ACTIVE' ? 'text-red-800 underline' : 'text-elara-forest underline'}
                      >
                        {room.status === 'ACTIVE' ? 'Archive' : 'Restore'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibleRooms.length === 0 && <p className="p-8 text-center text-sm text-elara-muted">No rooms match this search.</p>}
          </div>

          {editingRoom && editingRoom.status === 'ACTIVE' && (
            <section className="border elara-hairline bg-white p-6">
              <h3 className="font-display text-xl text-elara-dark">Room photographs</h3>
              <p className="mt-1 text-sm text-elara-muted">JPEG, PNG, or WebP; maximum 5 MB.</p>
              <label className="mt-4 inline-flex cursor-pointer items-center rounded-sm border border-elara-forest/25 px-4 py-2 text-sm text-elara-forest hover:bg-elara-ivory">
                Upload image
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="sr-only"
                  onChange={(event) => uploadImage(editingRoom.roomId, event.target.files?.[0])}
                />
              </label>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {(editingRoom.images || []).map((image) => (
                  <figure key={image.key} className="relative">
                    <AssetImage src={image.url} alt={`${editingRoom.name} room`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                    <button type="button" onClick={() => removeImage(editingRoom, image)} className="mt-2 text-sm text-red-800 underline">
                      Delete image
                    </button>
                  </figure>
                ))}
                {!(editingRoom.images || []).length && (
                  <p className="text-sm text-elara-muted">No S3 photographs are attached to this room.</p>
                )}
              </div>
            </section>
          )}
        </section>
      ) : view === 'payments' ? (
        <AdminTestPaymentPanel />
      ) : (
        <section className="space-y-5">
          <div>
            <h2 className="font-display text-3xl text-elara-dark">Booking management</h2>
            <p className="mt-1 text-sm text-elara-muted">
              Razorpay Standard Checkout is restricted to Test Mode. No real charges can be made.
              {!stats?.paymentConfigured && ' Add test credentials on the server to enable checkout.'}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="text-sm text-elara-muted">
              Search guest or booking
              <input value={bookingSearch} onChange={(event) => setBookingSearch(event.target.value)} className="mt-1 w-full rounded-sm border border-elara-forest/20 bg-white px-3 py-2.5 text-elara-dark" />
            </label>
            <label className="text-sm text-elara-muted">
              Status
              <select value={bookingStatus} onChange={(event) => setBookingStatus(event.target.value)} className="mt-1 w-full rounded-sm border border-elara-forest/20 bg-white px-3 py-2.5 text-elara-dark">
                <option value="">All statuses</option>
                {['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'COMPLETED'].map((status) => <option key={status} value={status}>{status.toLowerCase().replace(/_/g, ' ')}</option>)}
              </select>
            </label>
            <label className="text-sm text-elara-muted">
              Check-in from
              <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className="mt-1 w-full rounded-sm border border-elara-forest/20 bg-white px-3 py-2.5 text-elara-dark" />
            </label>
            <label className="text-sm text-elara-muted">
              Check-in to
              <input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} className="mt-1 w-full rounded-sm border border-elara-forest/20 bg-white px-3 py-2.5 text-elara-dark" />
            </label>
          </div>
          {bookings.length ? (
            <div className="space-y-4">
              {bookings.map((booking) => (
                <article key={booking.bookingId} className="border elara-hairline bg-white p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row">
                    <div>
                      <h3 className="font-display text-xl text-elara-dark">{booking.roomName}</h3>
                      <p className="mt-1 text-sm text-elara-muted">{booking.guest?.firstName} {booking.guest?.lastName} · {booking.guest?.email}</p>
                      <p className="mt-1 text-sm text-elara-muted">{dateLabel(booking.checkIn)} – {dateLabel(booking.checkOut)} · {booking.guestCount} guests</p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="font-medium text-elara-dark">
                        {formatCurrency(booking.totalPrice, booking.currency || 'USD')}
                      </p>
                      <p className="mt-1 text-xs uppercase tracking-wide text-elara-forest">{booking.status.toLowerCase()}</p>
                      {booking.paymentStatus && (
                        <p className="mt-1 text-xs text-elara-muted">
                          Payment: {booking.paymentStatus.toLowerCase()} · demo only
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t elara-hairline pt-4">
                    <p className="break-all text-xs text-elara-muted">Reference: {booking.bookingId}</p>
                    {['CONFIRMED', 'PENDING_PAYMENT'].includes(booking.status) && (
                      <div className="flex gap-3">
                        {booking.status === 'CONFIRMED' && booking.checkOut <= new Date().toISOString().slice(0, 10) && (
                          <button type="button" onClick={() => changeBookingStatus(booking, 'COMPLETED')} className="text-sm text-elara-forest underline">Mark completed</button>
                        )}
                        {(booking.status === 'PENDING_PAYMENT' || booking.checkIn > new Date().toISOString().slice(0, 10)) && (
                          <button type="button" onClick={() => changeBookingStatus(booking, 'CANCELLED')} className="text-sm text-red-800 underline">Cancel</button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="border elara-hairline bg-white p-10 text-center text-sm text-elara-muted">No bookings match the selected filters.</p>
          )}
        </section>
      )}
      <ConfirmActionDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description}
        confirmLabel={pendingConfirm?.confirmLabel || 'Confirm'}
        busy={confirmBusy}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={async () => {
          if (!pendingConfirm?.onConfirm) return;
          setConfirmBusy(true);
          try {
            await pendingConfirm.onConfirm();
            setPendingConfirm(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </div>
  );
}

export default AdminDashboardPage;
