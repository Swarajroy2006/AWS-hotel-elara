import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Button from '../../components/common/Button.jsx';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { cancelBooking, getMyBookings } from '../../services/api/bookingsService.js';
import {
  requestEmailChange,
  requestPhoneChange,
  updateCurrentProfile,
  verifyEmailChange,
  verifyPhoneChange,
} from '../../services/api/authService.js';
import { formatCurrency } from '../../utils/formatters.js';

const today = () => new Date().toISOString().slice(0, 10);
const formatDate = (value) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${value}T00:00:00.000Z`)
  );

function GuestAccountPage() {
  const { user, refreshUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentView = searchParams.get('view') === 'bookings' ? 'bookings' : 'profile';
  const [profile, setProfile] = useState({
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    phoneNumber: user.phoneNumber || '',
  });
  const [bookings, setBookings] = useState([]);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [pendingContact, setPendingContact] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhoneNumber, setNewPhoneNumber] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [activeBooking, setActiveBooking] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    getMyBookings()
      .then(setBookings)
      .catch((requestError) => {
        setError(requestError.response?.data?.error?.message || 'Your bookings could not be loaded.');
      })
      .finally(() => setLoadingBookings(false));
  }, []);

  useEffect(() => {
    setProfile({
      firstName: user.firstName || '',
      lastName: user.lastName || '',
      phoneNumber: user.phoneNumber || '',
    });
  }, [user]);

  const upcoming = useMemo(
    () => bookings.filter((booking) => booking.checkOut >= today() && booking.status === 'CONFIRMED'),
    [bookings]
  );
  const history = useMemo(
    () => bookings.filter((booking) => !upcoming.includes(booking)),
    [bookings, upcoming]
  );

  const saveProfile = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    setError('');
    setNotice('');
    try {
      await updateCurrentProfile({
        firstName: profile.firstName,
        lastName: profile.lastName,
      });
      await refreshUser();
      setNotice('Profile saved.');
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Profile changes could not be saved.');
    } finally {
      setSavingProfile(false);
    }
  };

  const sendContactCode = async (event, type) => {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      const result = type === 'email'
        ? await requestEmailChange(newEmail.trim())
        : await requestPhoneChange(newPhoneNumber.trim());
      setPendingContact(type);
      setNotice(result.message);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'A verification code could not be requested.');
    }
  };

  const verifyContactCode = async (event, type) => {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      if (type === 'email') await verifyEmailChange(emailCode.trim());
      else await verifyPhoneChange(phoneCode.trim());
      await refreshUser();
      setPendingContact('');
      setEmailCode('');
      setPhoneCode('');
      setNewEmail('');
      setNewPhoneNumber('');
      setNotice(type === 'email' ? 'Email address updated.' : 'Mobile number updated.');
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'The verification code could not be confirmed.');
    }
  };

  const cancelStay = async (booking) => {
    if (!window.confirm(`Cancel the stay at ${booking.roomName}?`)) return;
    setActiveBooking(booking.bookingId);
    setError('');
    setNotice('');
    try {
      const updated = await cancelBooking(booking.bookingId);
      setBookings((items) =>
        items.map((item) => (item.bookingId === updated.bookingId ? updated : item))
      );
      setNotice('Booking cancelled. The reserved nights have been released.');
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'This booking could not be cancelled.');
    } finally {
      setActiveBooking('');
    }
  };

  const renderBooking = (booking) => (
    <article key={booking.bookingId} className="border-b elara-hairline py-6 last:border-b-0">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h3 className="font-display text-2xl text-elara-dark">{booking.roomName}</h3>
          <p className="mt-1 text-sm text-elara-muted">
            {formatDate(booking.checkIn)} – {formatDate(booking.checkOut)} · {booking.guestCount}{' '}
            {booking.guestCount === 1 ? 'guest' : 'guests'}
          </p>
        </div>
        <span className="w-fit rounded-sm border border-elara-forest/20 px-3 py-1 text-xs font-medium text-elara-forest">
          {booking.status.toLowerCase()}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div className="text-sm text-elara-muted">
          <p>Booking reference: {booking.bookingId.slice(0, 8).toUpperCase()}</p>
          <p className="mt-1 text-elara-dark">
            {booking.nights.length} {booking.nights.length === 1 ? 'night' : 'nights'} ·{' '}
            {formatCurrency(booking.totalPrice, booking.currency)}
          </p>
        </div>
        {booking.status === 'CONFIRMED' && booking.checkIn > today() && (
          <button
            type="button"
            onClick={() => cancelStay(booking)}
            disabled={activeBooking === booking.bookingId}
            className="rounded-sm border border-red-300 px-4 py-2 text-sm text-red-800 hover:bg-red-50 disabled:opacity-60"
          >
            {activeBooking === booking.bookingId ? 'Cancelling…' : 'Cancel booking'}
          </button>
        )}
      </div>
    </article>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header>
        <p className="elara-eyebrow">Guest account</p>
        <h1 className="mt-2 font-display text-3xl leading-tight text-elara-dark sm:text-4xl">Your stays at Elara</h1>
      </header>

      <nav aria-label="Account sections" className="flex gap-6 border-b elara-hairline">
        {[
          ['profile', 'Profile'],
          ['bookings', 'Bookings'],
        ].map(([view, label]) => (
          <button
            key={view}
            type="button"
            onClick={() => setSearchParams(view === 'profile' ? {} : { view })}
            aria-current={currentView === view ? 'page' : undefined}
            className={`border-b-2 px-1 pb-3 text-sm ${
              currentView === view
                ? 'border-elara-gold text-elara-forest'
                : 'border-transparent text-elara-muted hover:text-elara-dark'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {error && (
        <p role="alert" className="rounded-sm border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-sm border border-green-300 bg-green-50 p-4 text-sm text-green-900">
          {notice}
        </p>
      )}

      {currentView === 'profile' ? (
        <section className="max-w-2xl rounded-sm border elara-hairline bg-white p-6 sm:p-8">
          <h2 className="font-display text-2xl text-elara-dark">Personal details</h2>
          <form onSubmit={saveProfile} className="mt-6 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                ['firstName', 'First name'],
                ['lastName', 'Last name'],
              ].map(([field, label]) => (
                <label key={field} className="block text-sm text-elara-muted">
                  {label}
                  <input
                    value={profile[field]}
                    onChange={(event) => setProfile({ ...profile, [field]: event.target.value })}
                    className="mt-1.5 w-full rounded-sm border border-elara-forest/20 px-3 py-2.5 text-elara-dark"
                    required
                  />
                </label>
              ))}
            </div>
            <label className="block text-sm text-elara-muted">
              Email address
              <input
                value={user.email || ''}
                readOnly
                className="mt-1.5 w-full rounded-sm border border-elara-forest/10 bg-elara-ivory px-3 py-2.5 text-elara-muted"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <label className="block text-sm text-elara-muted">
                New email address
                <input
                  type="email"
                  autoComplete="email"
                  value={newEmail}
                  onChange={(event) => setNewEmail(event.target.value)}
                  className="mt-1.5 w-full rounded-sm border border-elara-forest/20 px-3 py-2.5 text-elara-dark"
                />
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-end"
                disabled={!newEmail.trim() || savingProfile}
                onClick={(event) => sendContactCode(event, 'email')}
              >
                Verify new email
              </Button>
            </div>
            {pendingContact === 'email' && (
              <form onSubmit={(event) => verifyContactCode(event, 'email')} className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <label className="block text-sm text-elara-muted">
                  Email verification code
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={emailCode}
                    onChange={(event) => setEmailCode(event.target.value)}
                    className="mt-1.5 w-full rounded-sm border border-elara-forest/20 px-3 py-2.5 text-elara-dark"
                    required
                  />
                </label>
                <Button type="submit" variant="outline" size="sm" className="self-end">
                  Confirm email
                </Button>
              </form>
            )}
            <label className="block text-sm text-elara-muted">
              Phone number
              <input
                type="tel"
                value={profile.phoneNumber}
                readOnly
                className="mt-1.5 w-full rounded-sm border border-elara-forest/10 bg-elara-ivory px-3 py-2.5 text-elara-muted"
              />
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <label className="block text-sm text-elara-muted">
                  New mobile number
                  <input
                    type="tel"
                    autoComplete="tel"
                    value={newPhoneNumber}
                    onChange={(event) => setNewPhoneNumber(event.target.value)}
                    placeholder="+91 98765 43210"
                    className="mt-1.5 w-full rounded-sm border border-elara-forest/20 px-3 py-2.5 text-elara-dark"
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-end"
                  disabled={!newPhoneNumber.trim() || savingProfile}
                  onClick={(event) => sendContactCode(event, 'phone')}
                >
                  Verify new mobile
                </Button>
              </div>
              {pendingContact === 'phone' && (
                <form onSubmit={(event) => verifyContactCode(event, 'phone')} className="grid gap-3 sm:grid-cols-[1fr_auto]">
                  <label className="block text-sm text-elara-muted">
                    Mobile verification code
                    <input
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={phoneCode}
                      onChange={(event) => setPhoneCode(event.target.value)}
                      className="mt-1.5 w-full rounded-sm border border-elara-forest/20 px-3 py-2.5 text-elara-dark"
                      required
                    />
                  </label>
                  <Button type="submit" variant="outline" size="sm" className="self-end">
                    Confirm mobile
                  </Button>
                </form>
              )}
            </label>
            <Button type="submit" variant="primary" size="md" disabled={savingProfile}>
              {savingProfile ? 'Saving…' : 'Save profile'}
            </Button>
          </form>
        </section>
      ) : (
        <section className="rounded-sm border elara-hairline bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl text-elara-dark">Your bookings</h2>
              <p className="mt-1 text-sm text-elara-muted">Payment processing is not available online.</p>
            </div>
            <Button to={ROUTES.ROOMS} variant="outline" size="sm">
              Browse rooms
            </Button>
          </div>

          {loadingBookings ? (
            <p className="py-10 text-sm text-elara-muted" role="status">Loading your stays…</p>
          ) : bookings.length === 0 ? (
            <div className="py-10 text-center">
              <p className="font-display text-xl text-elara-dark">No bookings yet</p>
              <p className="mt-2 text-sm text-elara-muted">Choose your dates and find a room for your next stay.</p>
              <Link to={ROUTES.ROOMS} className="mt-4 inline-block text-sm text-elara-forest underline">
                Explore available rooms
              </Link>
            </div>
          ) : (
            <>
              {upcoming.length > 0 && (
                <div className="mt-5">
                  <h3 className="font-ui text-xs font-medium uppercase tracking-[0.12em] text-elara-muted">
                    Upcoming stays
                  </h3>
                  {upcoming.map(renderBooking)}
                </div>
              )}
              {history.length > 0 && (
                <div className="mt-8">
                  <h3 className="font-ui text-xs font-medium uppercase tracking-[0.12em] text-elara-muted">
                    Booking history
                  </h3>
                  {history.map(renderBooking)}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

export default GuestAccountPage;
