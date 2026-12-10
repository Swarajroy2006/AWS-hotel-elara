import { useEffect, useState } from 'react';
import Button from '../common/Button.jsx';
import ModalDialog from '../common/ModalDialog.jsx';
import { getRooms } from '../../services/api/roomsService.js';
import { modifyBooking, quoteBooking } from '../../services/api/bookingsService.js';
import { getApiErrorMessage } from '../../services/api/request.js';
import { addDaysToISODate, formatCurrency, getTodayISODate } from '../../utils/formatters.js';
import DateInput from '../common/DateInput.jsx';
import { focusFirstInvalidField } from '../../utils/formAccessibility.js';

export function BookingModifyModal({ booking, onUpdated, onClose }) {
  const initialRooms = Array.isArray(booking.rooms) && booking.rooms.length > 0
    ? booking.rooms.map((r) => r.roomId)
    : [booking.roomId];

  const [checkIn, setCheckIn] = useState(booking.checkIn);
  const [checkOut, setCheckOut] = useState(booking.checkOut);
  const [adults, setAdults] = useState(booking.adults ?? booking.guestCount ?? 1);
  const [children, setChildren] = useState(booking.children ?? 0);
  const [selectedRoomIds, setSelectedRoomIds] = useState(initialRooms);
  const [promoCode, setPromoCode] = useState(booking.promo?.code || '');
  const [availableRooms, setAvailableRooms] = useState([]);
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    getRooms()
      .then((res) => setAvailableRooms(res.rooms || []))
      .catch(() => setAvailableRooms([]));
  }, []);

  const validateDates = () => {
    const next = {};
    if (!checkIn) next['modify-checkin'] = 'Select a check-in date.';
    if (!checkOut) {
      next['modify-checkout'] = 'Select a check-out date.';
    } else if (checkIn && checkOut <= checkIn) {
      next['modify-checkout'] = 'Check-out must be at least one night after check-in.';
    }
    setFieldErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstInvalidField(next, ['modify-checkin', 'modify-checkout']);
      return false;
    }
    return true;
  };

  const previewQuote = async () => {
    if (!validateDates()) return;
    setQuoting(true);
    setError('');
    try {
      const nextQuote = await quoteBooking({
        checkIn,
        checkOut,
        rooms: selectedRoomIds.map((roomId) => ({ roomId, quantity: 1 })),
        adults: Number(adults),
        children: Number(children),
        ...(promoCode.trim() ? { promoCode: promoCode.trim() } : {}),
      });
      setQuote(nextQuote);
    } catch (err) {
      setQuote(null);
      setError(getApiErrorMessage(err, 'Could not calculate updated pricing.'));
    } finally {
      setQuoting(false);
    }
  };

  const toggleRoom = (roomId) => {
    setSelectedRoomIds((prev) => {
      if (prev.includes(roomId)) {
        if (prev.length === 1) return prev; // keep at least 1 room
        return prev.filter((id) => id !== roomId);
      }
      return [...prev, roomId];
    });
    setQuote(null);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (!validateDates()) return;
    setSaving(true);
    setError('');
    try {
      const updated = await modifyBooking(booking.bookingId, {
        checkIn,
        checkOut,
        rooms: selectedRoomIds.map((roomId) => ({ roomId, quantity: 1 })),
        adults: Number(adults),
        children: Number(children),
        promoCode: promoCode.trim() ? promoCode.trim() : null,
      });
      onUpdated(updated);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Your booking could not be modified.'));
    } finally {
      setSaving(false);
    }
  };

  const minCheckIn = addDaysToISODate(getTodayISODate(), 1);
  const minCheckOut = addDaysToISODate(checkIn || minCheckIn, 1);

  return (
    <ModalDialog
      open
      onClose={onClose}
      canClose={!saving}
      closeOnBackdrop={!saving}
      labelledBy="modify-booking-title"
      describedBy="modify-booking-desc"
      className="max-w-xl p-6 sm:p-8"
    >
      <h2 id="modify-booking-title" className="font-display text-2xl text-elara-dark">
        Modify your stay
      </h2>
      <p id="modify-booking-desc" className="mt-1 text-sm text-elara-muted">
        Update dates, rooms, guest count, or promo code. All totals are recalculated securely on the server.
      </p>

      <form onSubmit={handleSave} noValidate className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="modify-checkin" className="block text-sm text-elara-muted">
              Check-In
            </label>
            <DateInput
              id="modify-checkin"
              name="checkIn"
              min={minCheckIn}
              value={checkIn}
              onChange={(value) => {
                setCheckIn(value);
                setQuote(null);
                setFieldErrors((prev) => ({ ...prev, 'modify-checkin': undefined, 'modify-checkout': undefined }));
              }}
              ariaInvalid={Boolean(fieldErrors['modify-checkin'])}
              ariaDescribedBy={fieldErrors['modify-checkin'] ? 'modify-checkin-error' : undefined}
              className="mt-1 w-full rounded-sm border border-elara-forest/20 px-3 py-2 text-elara-dark"
              required
            />
            {fieldErrors['modify-checkin'] && (
              <p id="modify-checkin-error" className="mt-1 text-xs text-red-700">
                {fieldErrors['modify-checkin']}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="modify-checkout" className="block text-sm text-elara-muted">
              Check-Out
            </label>
            <DateInput
              id="modify-checkout"
              name="checkOut"
              min={minCheckOut}
              value={checkOut}
              onChange={(value) => {
                setCheckOut(value);
                setQuote(null);
                setFieldErrors((prev) => ({ ...prev, 'modify-checkout': undefined }));
              }}
              ariaInvalid={Boolean(fieldErrors['modify-checkout'])}
              ariaDescribedBy={fieldErrors['modify-checkout'] ? 'modify-checkout-error' : undefined}
              className="mt-1 w-full rounded-sm border border-elara-forest/20 px-3 py-2 text-elara-dark"
              required
            />
            {fieldErrors['modify-checkout'] && (
              <p id="modify-checkout-error" className="mt-1 text-xs text-red-700">
                {fieldErrors['modify-checkout']}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="modify-adults" className="block text-sm text-elara-muted">
              Adults
            </label>
            <input
              id="modify-adults"
              name="adults"
              type="number"
              min={1}
              max={24}
              value={adults}
              onChange={(e) => {
                setAdults(Number(e.target.value));
                setQuote(null);
              }}
              className="mt-1 w-full rounded-sm border border-elara-forest/20 px-3 py-2 text-elara-dark"
              required
            />
          </div>
          <div>
            <label htmlFor="modify-children" className="block text-sm text-elara-muted">
              Children
            </label>
            <input
              id="modify-children"
              name="children"
              type="number"
              min={0}
              max={24}
              value={children}
              onChange={(e) => {
                setChildren(Number(e.target.value));
                setQuote(null);
              }}
              className="mt-1 w-full rounded-sm border border-elara-forest/20 px-3 py-2 text-elara-dark"
              required
            />
          </div>
        </div>

        {availableRooms.length > 0 && (
          <div>
            <p className="text-sm text-elara-muted">Selected suites</p>
            <div className="mt-2 space-y-2">
              {availableRooms.map((room) => {
                const checked = selectedRoomIds.includes(room.roomId);
                return (
                  <label
                    key={room.roomId}
                    className={`flex cursor-pointer items-center justify-between rounded-sm border p-3 text-sm ${
                      checked ? 'border-elara-forest bg-elara-ivory/70' : 'border-elara-forest/15'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRoom(room.roomId)}
                      />
                      <span className="font-medium text-elara-dark">{room.name}</span>
                      <span className="text-xs text-elara-muted">(Max {room.maxOccupancy})</span>
                    </span>
                    <span className="text-elara-dark">{formatCurrency(room.pricePerNight)}/night</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <label htmlFor="modify-promo" className="sr-only">
            Promo code
          </label>
          <input
            id="modify-promo"
            name="promoCode"
            type="text"
            placeholder="Promo code (e.g. ELARA10)"
            value={promoCode}
            onChange={(e) => {
              setPromoCode(e.target.value.toUpperCase());
              setQuote(null);
            }}
            className="min-w-0 flex-1 rounded-sm border border-elara-forest/20 px-3 py-2 text-sm text-elara-dark"
          />
          <Button type="button" variant="outline" size="sm" onClick={previewQuote} disabled={quoting}>
            {quoting ? 'Calculating…' : 'Preview price'}
          </Button>
        </div>

        {quote && (
          <div role="status" aria-live="polite" className="rounded-sm border border-elara-forest/20 bg-elara-ivory p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-elara-muted">Room subtotal</span>
              <span>{formatCurrency(quote.pricing.roomSubtotal)}</span>
            </div>
            {quote.pricing.discountAmount > 0 && (
              <div className="mt-1 flex justify-between text-green-800">
                <span>Promo ({quote.promo?.code})</span>
                <span>-{formatCurrency(quote.pricing.discountAmount)}</span>
              </div>
            )}
            <div className="mt-1 flex justify-between text-elara-muted">
              <span>Taxes (GST)</span>
              <span>{formatCurrency(quote.pricing.taxAmount)}</span>
            </div>
            <div className="mt-1 flex justify-between text-elara-muted">
              <span>Service fee</span>
              <span>{formatCurrency(quote.pricing.serviceFeeAmount)}</span>
            </div>
            <div className="mt-2 flex justify-between border-t elara-hairline pt-2 font-medium text-elara-dark">
              <span>Updated total</span>
              <span>{formatCurrency(quote.pricing.totalAmount)}</span>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-sm border border-red-300 bg-red-50 p-3 text-sm text-red-900">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={saving}>
            {saving ? 'Saving changes…' : 'Confirm modification'}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

export default BookingModifyModal;
