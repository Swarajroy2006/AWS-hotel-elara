import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Calendar, Plus, Sparkles, Tag, Trash2, Users } from 'lucide-react';
import { useBookingSearch } from '../../context/BookingSearchContext.jsx';
import { ROOM_CATEGORIES } from '../../constants/roomCatalog.js';
import { ROUTES } from '../../constants/routes.js';
import { calculateNights, formatCurrency } from '../../utils/formatters.js';
import Button from '../common/Button.jsx';
import {
  createBooking,
  quoteBooking,
  retryBookingPayment,
  verifyBookingPayment,
} from '../../services/api/bookingsService.js';
import { getRooms } from '../../services/api/roomsService.js';
import { getApiErrorMessage } from '../../services/api/request.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { openRazorpayCheckout } from '../../services/payments/razorpayCheckout.js';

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
  const {
    searchCriteria,
    selectedRooms,
    updateSearchCriteria,
    addRoomToStay,
    removeRoomFromStay,
    clearSelectedRooms,
  } = useBookingSearch();

  const [catalogRooms, setCatalogRooms] = useState([]);
  const [extraRoomId, setExtraRoomId] = useState('');
  const [promoInput, setPromoInput] = useState(searchCriteria.promoCode || '');
  const [quote, setQuote] = useState(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [bookingComplete, setBookingComplete] = useState(false);
  const [pendingBooking, setPendingBooking] = useState(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  useEffect(() => {
    if (mode !== 'detail') return;
    getRooms()
      .then((res) => setCatalogRooms(res.rooms || []))
      .catch(() => setCatalogRooms([]));
  }, [mode]);

  const stayRooms = useMemo(() => {
    if (!room) return selectedRooms;
    const extras = selectedRooms.filter((item) => item.roomId !== room.roomId);
    return [room, ...extras];
  }, [room, selectedRooms]);

  const totalCapacity = useMemo(
    () => stayRooms.reduce((sum, item) => sum + Number(item.maxOccupancy || 1), 0),
    [stayRooms]
  );

  const addableRooms = useMemo(
    () => catalogRooms.filter((item) => !stayRooms.some((selected) => selected.roomId === item.roomId)),
    [catalogRooms, stayRooms]
  );

  const nights = calculateNights(searchCriteria.checkIn, searchCriteria.checkOut);
  const effectiveNights = nights > 0 ? nights : 1;
  const estimatedSubtotal = stayRooms.reduce(
    (sum, item) => sum + Number(item.pricePerNight || 0) * effectiveNights,
    0
  );

  const handleHeroSubmit = (event) => {
    event.preventDefault();
    const totalGuests = Number(searchCriteria.adults || 1) + Number(searchCriteria.children || 0);
    const params = new URLSearchParams({
      checkIn: searchCriteria.checkIn,
      checkOut: searchCriteria.checkOut,
      guests: String(totalGuests),
      category: searchCriteria.preferredCategory,
    });
    navigate(`${ROUTES.ROOMS}?${params.toString()}`);
  };

  const fetchServerQuote = async (overridePromo) => {
    if (!room) return;
    setQuote(null);
    setRequestError('');
    setBookingComplete(false);
    setPendingBooking(null);
    setAvailabilityLoading(true);
    const codeToApply = overridePromo !== undefined ? overridePromo : promoInput;
    try {
      const result = await quoteBooking({
        checkIn: searchCriteria.checkIn,
        checkOut: searchCriteria.checkOut,
        rooms: stayRooms.map((item) => ({ roomId: item.roomId, quantity: 1 })),
        adults: Number(searchCriteria.adults || 1),
        children: Number(searchCriteria.children || 0),
        ...(codeToApply.trim() ? { promoCode: codeToApply.trim() } : {}),
      });
      setQuote(result);
      updateSearchCriteria({ promoCode: codeToApply.trim() });
    } catch (error) {
      setRequestError(
        getApiErrorMessage(error, 'Availability and pricing could not be checked. Try again.')
      );
    } finally {
      setAvailabilityLoading(false);
    }
  };

  const handleDetailInquiry = (event) => {
    event.preventDefault();
    fetchServerQuote();
  };

  const openCheckout = async (bookingId, checkout) => {
    setRequestError('');
    setCheckoutOpen(true);
    try {
<<<<<<< HEAD
      const booking = await simulateBookingPayment(pendingBooking.bookingId, outcome);
      setPendingBooking(booking);
      setCheckoutOpen(false);
      setDemoCheckout(null);
      if (outcome === 'success' && booking.status === 'CONFIRMED' && booking.paymentStatus === 'SIMULATED') {
        setBookingComplete(true);
        clearSelectedRooms();
      } else {
        setRequestError('The demo payment failed. No money moved; your room hold remains active while you retry.');
      }
=======
      await openRazorpayCheckout(checkout, {
        onSuccess: async (result) => {
          const booking = await verifyBookingPayment(bookingId, result);
          if (booking.status !== 'CONFIRMED' || booking.paymentStatus !== 'CAPTURED') {
            throw new Error('Payment could not be verified. The booking remains unconfirmed.');
          }
          setPendingBooking(booking);
          setBookingComplete(true);
          setCheckoutOpen(false);
        },
        onFailure: () => {
          setCheckoutOpen(false);
          setRequestError('Payment was not completed. Your booking is still unconfirmed.');
        },
        onDismiss: () => {
          setCheckoutOpen(false);
          setRequestError('Payment window closed. Your room is held for a limited time.');
        },
      });
>>>>>>> d92f51e673259feaa7407e4eb43332b526e427e6
    } catch (error) {
      setCheckoutOpen(false);
      setRequestError(
        error.response?.data?.error?.message ||
          error.message ||
          'Razorpay Checkout could not be opened. Your booking is not confirmed.'
      );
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
      const activePromo = promoInput.trim();
      const { booking, checkout } = await createBooking({
        checkIn: searchCriteria.checkIn,
        checkOut: searchCriteria.checkOut,
        rooms: stayRooms.map((item) => ({ roomId: item.roomId, quantity: 1 })),
        adults: Number(searchCriteria.adults || 1),
        children: Number(searchCriteria.children || 0),
        ...(activePromo ? { promoCode: activePromo } : {}),
      });
      setPendingBooking(booking);
      await openCheckout(booking.bookingId, checkout);
    } catch (error) {
      setRequestError(
        getApiErrorMessage(error, 'Your booking could not be completed. Try again.')
      );
      setQuote(null);
    } finally {
      setBookingLoading(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!pendingBooking) return;
    setBookingLoading(true);
    setRequestError('');
    try {
      const { checkout } = await retryBookingPayment(pendingBooking.bookingId);
      await openCheckout(pendingBooking.bookingId, checkout);
    } catch (error) {
      setRequestError(
        getApiErrorMessage(error, 'Demo payment could not be restarted.')
      );
    } finally {
      setBookingLoading(false);
    }
  };

  if (mode === 'detail' && room) {
    const activePricing = quote?.pricing;
    const isAvailable = quote?.available;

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
            Max {totalCapacity} Guests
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
                  setQuote(null);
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
                  setQuote(null);
                  setBookingComplete(false);
                  setPendingBooking(null);
                }}
                className="w-full rounded-sm border border-elara-forest/20 bg-elara-ivory/60 px-3 py-2.5 text-sm text-elara-dark"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="detail-adults"
                className="mb-1.5 block font-ui text-[11px] font-medium uppercase tracking-[0.14em] text-elara-muted"
              >
                Adults
              </label>
              <select
                id="detail-adults"
                value={searchCriteria.adults}
                onChange={(e) => {
                  updateSearchCriteria({ adults: Number(e.target.value) });
                  setQuote(null);
                  setBookingComplete(false);
                  setPendingBooking(null);
                }}
                className="w-full rounded-sm border border-elara-forest/20 bg-elara-ivory/60 px-3 py-2.5 text-sm text-elara-dark"
              >
                {Array.from({ length: Math.max(1, totalCapacity) }, (_, i) => i + 1).map((num) => (
                  <option key={num} value={num}>
                    {num} {num === 1 ? 'Adult' : 'Adults'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="detail-children"
                className="mb-1.5 block font-ui text-[11px] font-medium uppercase tracking-[0.14em] text-elara-muted"
              >
                Children
              </label>
              <select
                id="detail-children"
                value={searchCriteria.children || 0}
                onChange={(e) => {
                  updateSearchCriteria({ children: Number(e.target.value) });
                  setQuote(null);
                  setBookingComplete(false);
                  setPendingBooking(null);
                }}
                className="w-full rounded-sm border border-elara-forest/20 bg-elara-ivory/60 px-3 py-2.5 text-sm text-elara-dark"
              >
                {Array.from({ length: Math.max(1, totalCapacity) }, (_, i) => i).map((num) => (
                  <option key={num} value={num}>
                    {num} {num === 1 ? 'Child' : 'Children'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Multi-room stay selector */}
          <div className="rounded-sm border border-elara-forest/15 bg-elara-ivory/40 p-3">
            <p className="font-ui text-[11px] font-medium uppercase tracking-[0.14em] text-elara-muted">
              Rooms in this stay ({stayRooms.length})
            </p>
            <ul className="mt-2 space-y-1.5 text-xs">
              {stayRooms.map((item, idx) => (
                <li key={item.roomId} className="flex items-center justify-between gap-2 text-elara-dark">
                  <span>
                    {item.name} · {formatCurrency(item.pricePerNight)}/night
                  </span>
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        removeRoomFromStay(item.roomId);
                        setQuote(null);
                      }}
                      aria-label={`Remove ${item.name}`}
                      className="text-red-700 hover:text-red-900"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {addableRooms.length > 0 && (
              <div className="mt-2.5 flex gap-2">
                <select
                  aria-label="Add another room to stay"
                  value={extraRoomId}
                  onChange={(e) => setExtraRoomId(e.target.value)}
                  className="flex-1 rounded-sm border border-elara-forest/20 bg-white px-2.5 py-1.5 text-xs text-elara-dark"
                >
                  <option value="">Add another suite…</option>
                  {addableRooms.map((item) => (
                    <option key={item.roomId} value={item.roomId}>
                      {item.name} ({formatCurrency(item.pricePerNight)}/night)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!extraRoomId}
                  onClick={() => {
                    const found = addableRooms.find((r) => r.roomId === extraRoomId);
                    if (found) {
                      addRoomToStay(found);
                      setExtraRoomId('');
                      setQuote(null);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-sm border border-elara-forest/30 bg-white px-2.5 py-1.5 text-xs font-medium text-elara-forest hover:bg-elara-ivory disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            )}
          </div>

          {/* Promo code */}
          <div>
            <label
              htmlFor="detail-promo"
              className="mb-1.5 flex items-center gap-1.5 font-ui text-[11px] font-medium uppercase tracking-[0.14em] text-elara-muted"
            >
              <Tag className="h-3 w-3 text-elara-gold" aria-hidden="true" />
              Promo Code
            </label>
            <div className="flex gap-2">
              <input
                id="detail-promo"
                type="text"
                placeholder="e.g. ELARA10 or WELCOME2000"
                value={promoInput}
                onChange={(e) => {
                  setPromoInput(e.target.value.toUpperCase());
                  setQuote(null);
                }}
                className="flex-1 rounded-sm border border-elara-forest/20 bg-elara-ivory/60 px-3 py-2 text-sm text-elara-dark"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fetchServerQuote(promoInput)}
                disabled={availabilityLoading}
              >
                Apply
              </Button>
            </div>
          </div>

          {/* Pricing summary */}
          <div className="space-y-2 border-t elara-hairline pt-4 text-sm">
            {activePricing ? (
              <>
                <div className="flex justify-between text-elara-muted">
                  <span>
                    Room subtotal ({effectiveNights} {effectiveNights === 1 ? 'night' : 'nights'})
                  </span>
                  <span className="font-medium text-elara-dark">
                    {formatCurrency(activePricing.roomSubtotal)}
                  </span>
                </div>
                {activePricing.discountAmount > 0 && (
                  <div className="flex justify-between text-green-800">
                    <span>Promo ({quote.promo?.code})</span>
                    <span>-{formatCurrency(activePricing.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-elara-muted">
                  <span>GST ({Math.round((activePricing.taxRate || 0) * 100)}%)</span>
                  <span>{formatCurrency(activePricing.taxAmount)}</span>
                </div>
                <div className="flex justify-between text-elara-muted">
                  <span>Service &amp; hospitality fee</span>
                  <span>{formatCurrency(activePricing.serviceFeeAmount)}</span>
                </div>
                <div className="flex justify-between border-t elara-hairline pt-2 font-medium text-elara-dark">
                  <span>Total (incl. taxes &amp; fees)</span>
                  <span className="font-display text-xl">{formatCurrency(activePricing.totalAmount)}</span>
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-between text-elara-muted">
                  <span>
                    Estimated rate ({effectiveNights} {effectiveNights === 1 ? 'night' : 'nights'})
                  </span>
                  <span className="font-medium text-elara-dark">
                    {formatCurrency(estimatedSubtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-elara-muted">
                  <span>Taxes &amp; service fee</span>
                  <span className="font-ui text-xs uppercase tracking-[0.12em] text-elara-gold">
                    Calculated on check
                  </span>
                </div>
              </>
            )}
          </div>

          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={availabilityLoading}>
            {availabilityLoading ? 'Checking dates & pricing…' : 'Check availability'}
          </Button>
        </form>

        {isAvailable && !pendingBooking && !bookingComplete && (
          <div className="mt-4 space-y-3 rounded-sm border border-green-300 bg-green-50 p-4 text-sm text-green-950">
            <p>
              All selected rooms are available. Total due:{' '}
              <strong>{formatCurrency(activePricing?.totalAmount)}</strong>.
            </p>
            {quote?.cancellationPolicy?.summary && (
              <p className="text-xs text-green-900">{quote.cancellationPolicy.summary}</p>
            )}
            <Button
              type="button"
              onClick={handleBooking}
              variant="primary"
              size="md"
              className="w-full"
              disabled={bookingLoading}
            >
              {bookingLoading ? 'Preparing Razorpay checkout…' : user ? 'Continue to payment' : 'Sign in to reserve'}
            </Button>
            <p className="text-center text-xs text-green-900">Razorpay Test Mode · no real charge</p>
          </div>
        )}

        {pendingBooking && !bookingComplete && (
          <div className="mt-4 space-y-3 rounded-sm border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <p>
              Your room hold is active until{' '}
              {new Date(pendingBooking.holdExpiresAt).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
<<<<<<< HEAD
              })}
              . {pendingBooking.paymentStatus === 'FAILED'
                ? 'Your previous demo payment attempt failed. Retry below while the hold is active.'
                : 'The booking is not confirmed until a successful demo outcome is selected.'}
=======
              })}. The booking is not confirmed until Razorpay verifies a captured payment.
>>>>>>> d92f51e673259feaa7407e4eb43332b526e427e6
            </p>
            <Button
              type="button"
              onClick={handleRetryPayment}
              variant="primary"
              size="md"
              className="w-full"
              disabled={bookingLoading || checkoutOpen}
            >
<<<<<<< HEAD
              {bookingLoading || checkoutOpen
                ? 'Demo payment is open…'
                : pendingBooking.paymentStatus === 'FAILED'
                  ? 'Retry demo payment'
                  : 'Continue to demo payment'}
=======
              {bookingLoading || checkoutOpen ? 'Checkout is open…' : 'Continue to Test Mode payment'}
>>>>>>> d92f51e673259feaa7407e4eb43332b526e427e6
            </Button>
            <Link to={`${ROUTES.GUEST_ACCOUNT}?view=bookings`} className="block text-center font-medium underline">
              View your bookings
            </Link>
          </div>
        )}

        {quote && !isAvailable && (
          <p role="status" className="mt-4 rounded-sm border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            One or more selected rooms are unavailable for these dates. Adjust your selection or stay window.
          </p>
        )}
        {requestError && (
          <p role="alert" className="mt-4 rounded-sm border border-red-300 bg-red-50 p-3 text-sm text-red-900">
            {requestError}
          </p>
        )}
        {bookingComplete && (
          <div role="status" aria-labelledby="booking-confirmation-title" className="mt-4 rounded-sm border border-green-300 bg-green-50 p-4 text-sm text-green-950">
            <p className="font-medium">Hotel Elara · Razorpay Test Mode</p>
            <h3 id="booking-confirmation-title" className="mt-1 font-display text-xl">
              Payment captured. Stay confirmed.
            </h3>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-green-300 pt-3">
              <dt>Room(s)</dt>
              <dd className="text-right font-medium">{pendingBooking.roomName}</dd>
              <dt>Stay</dt>
              <dd className="text-right font-medium">
                {formatStayDate(pendingBooking.checkIn)} – {formatStayDate(pendingBooking.checkOut)}
              </dd>
              <dt>Guests</dt>
              <dd className="text-right font-medium">
                {pendingBooking.guestCount} ({pendingBooking.adults} adults
                {pendingBooking.children > 0 ? `, ${pendingBooking.children} children` : ''})
              </dd>
              <dt>Nights</dt>
              <dd className="text-right font-medium">{pendingBooking.nights.length}</dd>
              <dt>Total</dt>
              <dd className="text-right font-medium">
                {formatCurrency(pendingBooking.pricing?.totalAmount ?? pendingBooking.totalPrice, pendingBooking.currency)}
              </dd>
              {pendingBooking.invoiceId && (
                <>
                  <dt>Invoice</dt>
                  <dd className="text-right font-medium">{pendingBooking.invoiceId}</dd>
                </>
              )}
              <dt>Payment status</dt>
              <dd className="text-right font-medium">Successful · Test Mode</dd>
            </dl>
            <p className="mt-3 break-all text-xs">Booking reference: {pendingBooking.bookingId}</p>
<<<<<<< HEAD
            <Link to={`${ROUTES.GUEST_ACCOUNT}?view=bookings`} className="mt-3 block font-medium text-elara-forest underline">
              Manage booking &amp; view invoice
=======
            <p className="mt-2 text-xs">This simulated payment does not charge real money.</p>
            <Link to={ROUTES.GUEST_ACCOUNT} className="mt-3 block font-medium text-elara-forest underline">
              View your bookings
>>>>>>> d92f51e673259feaa7407e4eb43332b526e427e6
            </Link>
          </div>
        )}

        <p className="mt-4 text-center text-xs text-elara-muted">
          Complimentary morning Veranda service &amp; valet parking included.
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
            {[1, 2, 3, 4, 5, 6].map((count) => (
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
