import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Calendar, Users, Sparkles } from 'lucide-react';
import { useBookingSearch } from '../../context/BookingSearchContext.jsx';
import { ROOM_CATEGORIES } from '../../constants/roomCatalog.js';
import { ROUTES } from '../../constants/routes.js';
import { calculateNights, formatCurrency } from '../../utils/formatters.js';
import Button from '../common/Button.jsx';
import DemoPaymentDialog from './DemoPaymentDialog.jsx';
import {
  createBooking,
  getRoomAvailability,
  retryBookingPayment,
  simulateBookingPayment,
} from '../../services/api/bookingsService.js';
import { getApiErrorMessage } from '../../services/api/request.js';
import { useAuth } from '../../context/AuthContext.jsx';

const formatStayDate = (value) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${value}T00:00:00.000Z`)
  );

/**
 * Reusable stay search / availability panel.
 * Mode "hero": horizontal editorial search bar on Homepage.
 * Mode "detail": vertical reservation summary panel on Room Details page.
 */
export function BookingSearchBar({ mode = 'hero', room = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { searchCriteria, updateSearchCriteria } = useBookingSearch();
  const [availability, setAvailability] = useState(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [bookingComplete, setBookingComplete] = useState(false);
  const [pendingBooking, setPendingBooking] = useState(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [demoCheckout, setDemoCheckout] = useState(null);

  const nights = calculateNights(searchCriteria.checkIn, searchCriteria.checkOut);
  const effectiveNights = nights > 0 ? nights : 1;
  const estimatedSubtotal = room ? room.pricePerNight * effectiveNights : 0;

  const handleHeroSubmit = (event) => {
    event.preventDefault();
    const params = new URLSearchParams({
      checkIn: searchCriteria.checkIn,
      checkOut: searchCriteria.checkOut,
      guests: String(searchCriteria.adults),
      category: searchCriteria.preferredCategory,
    });
    navigate(`${ROUTES.ROOMS}?${params.toString()}`);
  };

  const handleDetailInquiry = (event) => {
    event.preventDefault();
    setAvailability(null);
    setRequestError('');
    setBookingComplete(false);
    setPendingBooking(null);
    setAvailabilityLoading(true);
    getRoomAvailability(room.roomId, {
      checkIn: searchCriteria.checkIn,
      checkOut: searchCriteria.checkOut,
      guests: searchCriteria.adults,
    })
      .then(setAvailability)
      .catch((error) => {
        setRequestError(
          getApiErrorMessage(error, 'Availability could not be checked. Try again.')
        );
      })
      .finally(() => setAvailabilityLoading(false));
  };

  const openCheckout = (checkout) => {
    setRequestError('');
    setDemoCheckout(checkout);
    setCheckoutOpen(true);
  };

  const handleDemoOutcome = async (outcome) => {
    if (!pendingBooking) return;
    setBookingLoading(true);
    setRequestError('');
    try {
      const booking = await simulateBookingPayment(pendingBooking.bookingId, outcome);
      setPendingBooking(booking);
      setCheckoutOpen(false);
      setDemoCheckout(null);
      if (outcome === 'success' && booking.status === 'CONFIRMED' && booking.paymentStatus === 'SIMULATED') {
        setBookingComplete(true);
      } else {
        setRequestError('The demo payment failed. No money moved; your room hold remains active while you retry.');
      }
    } catch (error) {
      setRequestError(getApiErrorMessage(error, 'The demo payment could not be recorded.'));
      setCheckoutOpen(false);
      setDemoCheckout(null);
    } finally {
      setBookingLoading(false);
    }
  };

  const handleBooking = async () => {
    if (!user) {
      navigate(`${ROUTES.LOGIN}?next=${encodeURIComponent(location.pathname)}`);
      return;
    }
    setBookingLoading(true);
    setRequestError('');
    try {
      const { booking, checkout } = await createBooking({
        roomId: room.roomId,
        checkIn: searchCriteria.checkIn,
        checkOut: searchCriteria.checkOut,
        guests: searchCriteria.adults,
      });
      setPendingBooking(booking);
      openCheckout(checkout);
    } catch (error) {
      setRequestError(
        getApiErrorMessage(error, 'Your booking could not be completed. Try again.')
      );
      setAvailability(null);
    } finally {
      setBookingLoading(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!pendingBooking) return;
    setBookingLoading(true);
    setRequestError('');
    try {
      const { booking, checkout } = await retryBookingPayment(pendingBooking.bookingId);
      setPendingBooking(booking);
      openCheckout(checkout);
    } catch (error) {
      setRequestError(
        error.response?.data?.error?.message || 'Demo payment could not be restarted.'
      );
    } finally {
      setBookingLoading(false);
    }
  };

  if (mode === 'detail' && room) {
    return (
      <aside
        id="reserve"
        aria-label="Stay reservation summary"
        className="rounded-sm border elara-hairline bg-white p-6 sm:p-8"
      >
        <div className="flex items-baseline justify-between border-b elara-hairline pb-5">
          <div>
            <span className="font-display text-3xl text-elara-dark">
              {formatCurrency(room.pricePerNight)}
            </span>
            <span className="ml-1.5 text-sm text-elara-muted">/ night</span>
          </div>
          <span className="font-ui text-xs uppercase tracking-[0.16em] text-elara-gold">
            Max {room.maxOccupancy} Guests
          </span>
        </div>

        <form onSubmit={handleDetailInquiry} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <div>
              <label
                htmlFor="detail-checkin"
                className="mb-1.5 block font-ui text-[11px] font-medium uppercase tracking-[0.14em] text-elara-muted"
              >
                Check-In
              </label>
              <input
                id="detail-checkin"
                type="date"
                min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)}
                value={searchCriteria.checkIn}
                onChange={(e) => {
                  updateSearchCriteria({ checkIn: e.target.value });
                  setAvailability(null);
                  setBookingComplete(false);
                  setPendingBooking(null);
                }}
                className="w-full rounded-sm border border-elara-forest/20 bg-elara-ivory/60 px-3 py-2.5 text-sm text-elara-dark"
                required
              />
            </div>
            <div>
              <label
                htmlFor="detail-checkout"
                className="mb-1.5 block font-ui text-[11px] font-medium uppercase tracking-[0.14em] text-elara-muted"
              >
                Check-Out
              </label>
              <input
                id="detail-checkout"
                type="date"
                min={searchCriteria.checkIn}
                value={searchCriteria.checkOut}
                onChange={(e) => {
                  updateSearchCriteria({ checkOut: e.target.value });
                  setAvailability(null);
                  setBookingComplete(false);
                  setPendingBooking(null);
                }}
                className="w-full rounded-sm border border-elara-forest/20 bg-elara-ivory/60 px-3 py-2.5 text-sm text-elara-dark"
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="detail-guests"
              className="mb-1.5 block font-ui text-[11px] font-medium uppercase tracking-[0.14em] text-elara-muted"
            >
              Guests
            </label>
            <select
              id="detail-guests"
              value={searchCriteria.adults}
              onChange={(e) => {
                updateSearchCriteria({ adults: Number(e.target.value) });
                setAvailability(null);
                setBookingComplete(false);
                setPendingBooking(null);
              }}
              className="w-full rounded-sm border border-elara-forest/20 bg-elara-ivory/60 px-3 py-2.5 text-sm text-elara-dark"
            >
              {Array.from({ length: room.maxOccupancy }, (_, i) => i + 1).map((num) => (
                <option key={num} value={num}>
                  {num} {num === 1 ? 'Guest' : 'Guests'}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 border-t elara-hairline pt-4 text-sm">
            <div className="flex justify-between text-elara-muted">
              <span>
                {formatCurrency(room.pricePerNight)} × {effectiveNights}{' '}
                {effectiveNights === 1 ? 'night' : 'nights'}
              </span>
              <span className="text-elara-dark font-medium">
                {formatCurrency(estimatedSubtotal)}
              </span>
            </div>
            <div className="flex justify-between text-elara-muted">
              <span>Estimated rate subtotal</span>
              <span className="font-ui text-xs uppercase tracking-[0.12em] text-elara-gold">
                Excl. taxes
              </span>
            </div>
          </div>

          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={availabilityLoading}>
            {availabilityLoading ? 'Checking dates…' : 'Check availability'}
          </Button>
        </form>

        {availability?.available && !pendingBooking && !bookingComplete && (
          <div className="mt-4 space-y-3 rounded-sm border border-green-300 bg-green-50 p-4 text-sm text-green-950">
            <p>These dates are available. The final total is calculated securely when you reserve.</p>
            <Button
              type="button"
              onClick={handleBooking}
              variant="primary"
              size="md"
              className="w-full"
              disabled={bookingLoading}
            >
              {bookingLoading ? 'Preparing demo checkout…' : user ? 'Continue to demo payment' : 'Sign in to reserve'}
            </Button>
            <p className="text-center text-xs text-green-900">Demo payment only · no money moves</p>
          </div>
        )}

        {pendingBooking && !bookingComplete && (
          <div className="mt-4 space-y-3 rounded-sm border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <p>
              Your room is held until {new Date(pendingBooking.holdExpiresAt).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              })}. The booking is not confirmed until a successful demo outcome is selected.
            </p>
            <Button
              type="button"
              onClick={handleRetryPayment}
              variant="primary"
              size="md"
              className="w-full"
              disabled={bookingLoading || checkoutOpen}
            >
              {bookingLoading || checkoutOpen ? 'Demo payment is open…' : 'Continue to demo payment'}
            </Button>
            <Link to={ROUTES.GUEST_ACCOUNT} className="block text-center font-medium underline">
              View your bookings
            </Link>
          </div>
        )}

        {availability && !availability.available && (
          <p role="status" className="mt-4 rounded-sm border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            This room is not available for the selected dates. Choose another stay window.
          </p>
        )}
        {requestError && (
          <p role="alert" className="mt-4 rounded-sm border border-red-300 bg-red-50 p-3 text-sm text-red-900">
            {requestError}
          </p>
        )}
        {bookingComplete && (
          <div role="status" aria-labelledby="booking-confirmation-title" className="mt-4 rounded-sm border border-green-300 bg-green-50 p-4 text-sm text-green-950">
            <p className="font-medium">Hotel Elara · Demo payment</p>
            <h3 id="booking-confirmation-title" className="mt-1 font-display text-xl">
              Demo payment complete. Stay confirmed.
            </h3>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-green-300 pt-3">
              <dt>Room</dt>
              <dd className="text-right font-medium">{pendingBooking.roomName}</dd>
              <dt>Stay</dt>
              <dd className="text-right font-medium">
                {formatStayDate(pendingBooking.checkIn)} – {formatStayDate(pendingBooking.checkOut)}
              </dd>
              <dt>Guests</dt>
              <dd className="text-right font-medium">{pendingBooking.guestCount}</dd>
              <dt>Nights</dt>
              <dd className="text-right font-medium">{pendingBooking.nights.length}</dd>
              <dt>Total</dt>
              <dd className="text-right font-medium">
                {formatCurrency(pendingBooking.totalPrice, pendingBooking.currency)}
              </dd>
              <dt>Payment status</dt>
              <dd className="text-right font-medium">Simulated · no money charged</dd>
            </dl>
            <p className="mt-3 break-all text-xs">Booking reference: {pendingBooking.bookingId}</p>
            <p className="mt-2 text-xs">This booking is a demo record; no payment was collected.</p>
            <Link to={ROUTES.GUEST_ACCOUNT} className="mt-3 block font-medium text-elara-forest underline">
              View your bookings
            </Link>
          </div>
        )}

        <p className="mt-4 text-center text-xs text-elara-muted">
          Complimentary morning Veranda service & valet parking included.
        </p>
        {checkoutOpen && demoCheckout && (
          <DemoPaymentDialog
            checkout={demoCheckout}
            busy={bookingLoading}
            onOutcome={handleDemoOutcome}
            onClose={() => {
              setCheckoutOpen(false);
              setDemoCheckout(null);
              setRequestError('Demo payment closed. Your room hold remains active until it expires.');
            }}
          />
        )}
      </aside>
    );
  }

  return (
    <form
      onSubmit={handleHeroSubmit}
      aria-label="Search hotel availability"
      className="rounded-sm border border-elara-forest/15 bg-elara-ivory p-5 shadow-sm sm:p-6 lg:p-7"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-3">
          <label
            htmlFor="hero-checkin"
            className="mb-1.5 flex items-center gap-1.5 font-ui text-[11px] font-medium uppercase tracking-[0.15em] text-elara-muted"
          >
            <Calendar className="h-3.5 w-3.5 text-elara-gold" aria-hidden="true" />
            Check-In
          </label>
          <input
            id="hero-checkin"
            type="date"
            value={searchCriteria.checkIn}
            onChange={(e) => updateSearchCriteria({ checkIn: e.target.value })}
            className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
            required
          />
        </div>

        <div className="lg:col-span-3">
          <label
            htmlFor="hero-checkout"
            className="mb-1.5 flex items-center gap-1.5 font-ui text-[11px] font-medium uppercase tracking-[0.15em] text-elara-muted"
          >
            <Calendar className="h-3.5 w-3.5 text-elara-gold" aria-hidden="true" />
            Check-Out
          </label>
          <input
            id="hero-checkout"
            type="date"
            min={searchCriteria.checkIn}
            value={searchCriteria.checkOut}
            onChange={(e) => updateSearchCriteria({ checkOut: e.target.value })}
            className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
            required
          />
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="hero-guests"
            className="mb-1.5 flex items-center gap-1.5 font-ui text-[11px] font-medium uppercase tracking-[0.15em] text-elara-muted"
          >
            <Users className="h-3.5 w-3.5 text-elara-gold" aria-hidden="true" />
            Guests
          </label>
          <select
            id="hero-guests"
            value={searchCriteria.adults}
            onChange={(e) => updateSearchCriteria({ adults: Number(e.target.value) })}
            className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
          >
            {[1, 2, 3, 4].map((count) => (
              <option key={count} value={count}>
                {count} {count === 1 ? 'Guest' : 'Guests'}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="hero-category"
            className="mb-1.5 flex items-center gap-1.5 font-ui text-[11px] font-medium uppercase tracking-[0.15em] text-elara-muted"
          >
            <Sparkles className="h-3.5 w-3.5 text-elara-gold" aria-hidden="true" />
            Sanctuary
          </label>
          <select
            id="hero-category"
            value={searchCriteria.preferredCategory}
            onChange={(e) => updateSearchCriteria({ preferredCategory: e.target.value })}
            className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
          >
            {ROOM_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2 lg:col-span-2">
          <Button type="submit" variant="primary" size="md" className="w-full py-3">
            Search Rooms
          </Button>
        </div>
      </div>
    </form>
  );
}

export default BookingSearchBar;

