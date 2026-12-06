import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Calendar, Users, Sparkles } from 'lucide-react';
import { useBookingSearch } from '../../context/BookingSearchContext.jsx';
import { ROOM_CATEGORIES } from '../../constants/roomCatalog.js';
import { ROUTES } from '../../constants/routes.js';
import { calculateNights, formatCurrency } from '../../utils/formatters.js';
import Button from '../common/Button.jsx';
import { getRoomAvailability, createBooking } from '../../services/api/bookingsService.js';
import { getApiErrorMessage } from '../../services/api/request.js';
import { useAuth } from '../../context/AuthContext.jsx';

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

  const handleBooking = async () => {
    if (!user) {
      navigate(`${ROUTES.LOGIN}?next=${encodeURIComponent(location.pathname)}`);
      return;
    }
    setBookingLoading(true);
    setRequestError('');
    try {
      await createBooking({
        roomId: room.roomId,
        checkIn: searchCriteria.checkIn,
        checkOut: searchCriteria.checkOut,
        guests: searchCriteria.adults,
      });
      setBookingComplete(true);
    } catch (error) {
      setRequestError(
        getApiErrorMessage(error, 'Your booking could not be completed. Try again.')
      );
      setAvailability(null);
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

        {availability?.available && !bookingComplete && (
          <div className="mt-4 space-y-3 rounded-sm border border-green-300 bg-green-50 p-4 text-sm text-green-950">
            <p>These dates are available. Your total will be recalculated when you reserve.</p>
            <Button
              type="button"
              onClick={handleBooking}
              variant="primary"
              size="md"
              className="w-full"
              disabled={bookingLoading}
            >
              {bookingLoading ? 'Confirming stay…' : user ? 'Reserve this suite' : 'Sign in to reserve'}
            </Button>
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
          <div role="status" className="mt-4 rounded-sm border border-green-300 bg-green-50 p-4 text-sm text-green-950">
            Your reservation is confirmed.
            <Link to={ROUTES.GUEST_ACCOUNT} className="mt-2 block font-medium text-elara-forest underline">
              View your bookings
            </Link>
          </div>
        )}

        <p className="mt-4 text-center text-xs text-elara-muted">
          Complimentary morning Veranda service & valet parking included.
        </p>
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

