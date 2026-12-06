import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Button from '../../components/common/Button.jsx';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  cancelBooking,
  getBookingInvoice,
  getMyBookings,
  resendBookingConfirmation,
  retryBookingPayment,
<<<<<<< HEAD
  sendBookingReminder,
  simulateBookingPayment,
} from '../../services/api/bookingsService.js';
import DemoPaymentDialog from '../../components/booking/DemoPaymentDialog.jsx';
import BookingInvoiceModal from '../../components/booking/BookingInvoiceModal.jsx';
import BookingModifyModal from '../../components/booking/BookingModifyModal.jsx';
import BookingTimeline from '../../components/booking/BookingTimeline.jsx';
=======
  verifyBookingPayment,
} from '../../services/api/bookingsService.js';
import { openRazorpayCheckout } from '../../services/payments/razorpayCheckout.js';
>>>>>>> d92f51e673259feaa7407e4eb43332b526e427e6
import {
  requestEmailChange,
  requestPhoneChange,
  updateCurrentProfile,
  verifyEmailChange,
  verifyPhoneChange,
  uploadProfilePhoto,
  removeProfilePhoto,
} from '../../services/api/authService.js';
import { formatCurrency } from '../../utils/formatters.js';

const today = () => new Date().toISOString().slice(0, 10);
const formatDate = (value) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${value}T00:00:00.000Z`)
  );
const maskEmail = (value) => {
  if (!value) return 'Not added';
  const [name, domain] = value.split('@');
  return `${name.slice(0, 1)}${'*'.repeat(Math.max(3, name.length - 1))}@${domain}`;
};
const maskPhone = (value) => value
  ? `${'*'.repeat(Math.max(0, value.length - 4))}${value.slice(-4)}`
  : 'Not added';
const photoTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const initials = (user) => `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || 'G';
const bookingStatusLabel = {
  PENDING_PAYMENT: 'Pending payment',
  CONFIRMED: 'Confirmed',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
};
const paymentStatusLabel = {
  CREATED: 'Pending',
  FAILED: 'Failed',
  CAPTURED: 'Successful · Test Mode',
  EXPIRED: 'Expired',
};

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
  const [sendingContact, setSendingContact] = useState(false);
  const [verifyingContact, setVerifyingContact] = useState(false);
  const [pendingContact, setPendingContact] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhoneNumber, setNewPhoneNumber] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [resendCountdown, setResendCountdown] = useState(0);
  const [activeBooking, setActiveBooking] = useState('');
<<<<<<< HEAD
  const [demoCheckout, setDemoCheckout] = useState(null);
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [invoiceModal, setInvoiceModal] = useState(null);
  const [modifyingBooking, setModifyingBooking] = useState(null);
  const [expandedTimelines, setExpandedTimelines] = useState({});
=======
>>>>>>> d92f51e673259feaa7407e4eb43332b526e427e6
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const photoInputRef = useRef(null);

  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  const selectPhoto = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setNotice('');
    if (!photoTypes.includes(file.type)) return setError('Choose a JPEG, PNG, WebP, or AVIF image.');
    if (file.size > 5 * 1024 * 1024) return setError('Profile photos must be 5 MB or smaller.');
    const nextUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      setPhotoPreview(nextUrl);
      setPhotoFile(file);
    };
    image.onerror = () => {
      URL.revokeObjectURL(nextUrl);
      setError('This image could not be previewed. Choose another file.');
    };
    image.src = nextUrl;
  };

  const savePhoto = async () => {
    if (!photoFile) return;
    setPhotoBusy(true); setError(''); setNotice('');
    try {
      await uploadProfilePhoto(photoFile);
      await refreshUser();
      setPhotoFile(null);
      setPhotoPreview('');
      setNotice('Profile photo saved.');
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'The profile photo could not be saved.');
    } finally { setPhotoBusy(false); }
  };

  const deletePhoto = async () => {
    setPhotoBusy(true); setError(''); setNotice('');
    try {
      await removeProfilePhoto();
      await refreshUser();
      setConfirmRemove(false);
      setNotice('Profile photo removed.');
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'The profile photo could not be removed.');
    } finally { setPhotoBusy(false); }
  };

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

  useEffect(() => {
    if (resendCountdown <= 0) return undefined;
    const timer = setTimeout(() => setResendCountdown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  const upcoming = useMemo(
    () => bookings.filter((booking) =>
      booking.checkOut >= today() && ['CONFIRMED', 'PENDING_PAYMENT'].includes(booking.status)
    ),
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
    setSendingContact(true);
    try {
      const result = type === 'email'
        ? await requestEmailChange(newEmail.trim(), currentPassword)
        : await requestPhoneChange(newPhoneNumber.trim(), currentPassword);
      setPendingContact(type);
      setCurrentPassword('');
      setResendCountdown(result.resendAfterSeconds || 0);
      setNotice(result.message);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'A verification code could not be requested.');
    } finally {
      setSendingContact(false);
    }
  };

  const verifyContactCode = async (event, type) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setVerifyingContact(true);
    try {
      if (type === 'email') await verifyEmailChange(emailCode.trim());
      else await verifyPhoneChange(phoneCode.trim());
      await refreshUser();
      setPendingContact('');
      setEmailCode('');
      setPhoneCode('');
      setNewEmail('');
      setNewPhoneNumber('');
      setResendCountdown(0);
      setNotice(type === 'email' ? 'Email address updated.' : 'Mobile number updated.');
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'The verification code could not be confirmed.');
    } finally {
      setVerifyingContact(false);
    }
  };

  const cancelStay = async (booking) => {
    const isWithinFreeWindow =
      booking.status === 'PENDING_PAYMENT' ||
      !booking.cancellationPolicy?.freeCancellationUntil ||
      new Date().toISOString() <= booking.cancellationPolicy.freeCancellationUntil;
    const action = booking.status === 'PENDING_PAYMENT' ? 'Cancel this payment hold' : 'Cancel the stay';
    const penaltyHint =
      booking.status === 'CONFIRMED' && !isWithinFreeWindow && booking.cancellationPolicy?.penaltyValue
        ? `\n\nNote: Free cancellation window has passed. A policy fee of ${formatCurrency(
            booking.cancellationPolicy.penaltyValue,
            booking.currency || 'INR'
          )} applies.`
        : '';
    if (!window.confirm(`${action} at ${booking.roomName}?${penaltyHint}`)) return;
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

  const openInvoice = async (booking) => {
    setActiveBooking(booking.bookingId);
    setError('');
    try {
      const invoice = await getBookingInvoice(booking.bookingId);
      setInvoiceModal(invoice);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'The invoice could not be loaded.');
    } finally {
      setActiveBooking('');
    }
  };

  const handleResendConfirmation = async (booking) => {
    setActiveBooking(booking.bookingId);
    setError('');
    setNotice('');
    try {
      const updated = await resendBookingConfirmation(booking.bookingId);
      setBookings((items) =>
        items.map((item) => (item.bookingId === updated.bookingId ? updated : item))
      );
      setNotice('Confirmation email sent.');
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Confirmation email could not be sent.');
    } finally {
      setActiveBooking('');
    }
  };

  const handleSendReminder = async (booking) => {
    setActiveBooking(booking.bookingId);
    setError('');
    setNotice('');
    try {
      const updated = await sendBookingReminder(booking.bookingId);
      setBookings((items) =>
        items.map((item) => (item.bookingId === updated.bookingId ? updated : item))
      );
      setNotice('Stay reminder email sent.');
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Stay reminder email could not be sent.');
    } finally {
      setActiveBooking('');
    }
  };

  const toggleTimeline = (bookingId) => {
    setExpandedTimelines((prev) => ({ ...prev, [bookingId]: !prev[bookingId] }));
  };

  const continuePayment = async (booking) => {
    setActiveBooking(booking.bookingId);
    setError('');
    setNotice('');
    try {
      const { checkout } = await retryBookingPayment(booking.bookingId);
      await openRazorpayCheckout(checkout, {
        onSuccess: async (result) => {
          const updated = await verifyBookingPayment(booking.bookingId, result);
          if (updated.status !== 'CONFIRMED' || updated.paymentStatus !== 'CAPTURED') {
            throw new Error('Payment could not be verified. The booking remains unconfirmed.');
          }
          setBookings((items) =>
            items.map((item) => (item.bookingId === updated.bookingId ? updated : item))
          );
          setNotice('Test payment captured and booking confirmed.');
          setActiveBooking('');
        },
        onFailure: () => {
          setError('Payment was not completed. The booking remains unconfirmed.');
          setActiveBooking('');
        },
        onDismiss: () => {
          setActiveBooking('');
          setNotice('Payment window closed. The room hold remains active until it expires.');
        },
      });
    } catch (requestError) {
      setError(
        requestError.response?.data?.error?.message ||
          requestError.message ||
          'Test payment could not be started.'
      );
      setActiveBooking('');
    }
  };

<<<<<<< HEAD
  const finishDemoPayment = async (outcome) => {
    if (!activeBooking) return;
    setPaymentSubmitting(true);
    setError('');
    setNotice('');
    try {
      const updated = await simulateBookingPayment(activeBooking, outcome);
      setBookings((items) =>
        items.map((item) => (item.bookingId === updated.bookingId ? updated : item))
      );
      setDemoCheckout(null);
      setActiveBooking('');
      if (updated.status === 'CONFIRMED' && updated.paymentStatus === 'SIMULATED') {
        setNotice('Demo payment completed and booking confirmed. No money was collected.');
      } else {
        setError('The demo payment failed. No money moved; you can retry while the room hold remains active.');
      }
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'The demo payment could not be recorded.');
      setDemoCheckout(null);
      setActiveBooking('');
    } finally {
      setPaymentSubmitting(false);
    }
  };

  const renderBooking = (booking) => {
    const currency = booking.pricing?.currency || booking.currency || 'INR';
    const totalAmount = booking.pricing?.totalAmount ?? booking.totalPrice;
    const holdActive =
      booking.status === 'PENDING_PAYMENT' &&
      booking.holdExpiresAtEpoch > Math.floor(Date.now() / 1000);
    const canModify =
      holdActive || (booking.status === 'CONFIRMED' && booking.checkIn > today());
    const showTimeline = Boolean(expandedTimelines[booking.bookingId]);

    return (
      <article key={booking.bookingId} className="border-b elara-hairline py-6 last:border-b-0">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <h3 className="font-display text-2xl text-elara-dark">{booking.roomName}</h3>
            <p className="mt-1 text-sm text-elara-muted">
              {formatDate(booking.checkIn)} – {formatDate(booking.checkOut)} · {booking.guestCount}{' '}
              {booking.guestCount === 1 ? 'guest' : 'guests'}
              {booking.adults !== undefined && (
                <span>
                  {' '}
                  ({booking.adults} {booking.adults === 1 ? 'adult' : 'adults'}
                  {booking.children > 0 ? `, ${booking.children} ${booking.children === 1 ? 'child' : 'children'}` : ''})
                </span>
              )}
            </p>
            {Array.isArray(booking.rooms) && booking.rooms.length > 1 && (
              <ul className="mt-2 space-y-0.5 text-xs text-elara-muted">
                {booking.rooms.map((r) => (
                  <li key={r.roomId}>
                    • {r.roomName} ({r.guestCount} guests · {formatCurrency(r.pricePerNight, currency)}/night)
                  </li>
                ))}
              </ul>
            )}
          </div>
          <span className="w-fit rounded-sm border border-elara-forest/20 px-3 py-1 text-xs font-medium text-elara-forest">
            {bookingStatusLabel[booking.status] || booking.status}
          </span>
=======
  const renderBooking = (booking) => (
    <article key={booking.bookingId} className="border-b elara-hairline py-6 last:border-b-0">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h3 className="font-display text-2xl text-elara-dark">{booking.roomName}</h3>
          <p className="mt-1 text-sm text-elara-muted">
            {formatDate(booking.checkIn)} – {formatDate(booking.checkOut)} · {booking.guestCount}{' '}
            {booking.guestCount === 1 ? 'guest' : 'guests'}
          </p>
>>>>>>> d92f51e673259feaa7407e4eb43332b526e427e6
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1 text-sm text-elara-muted">
            <p>
              Booking reference: <span className="font-medium text-elara-dark">{booking.bookingId.slice(0, 8).toUpperCase()}</span>
              {booking.invoiceId && <span> · Invoice: {booking.invoiceId}</span>}
            </p>
            <p className="text-elara-dark">
              {booking.nights.length} {booking.nights.length === 1 ? 'night' : 'nights'} · Total{' '}
              <span className="font-medium">{formatCurrency(totalAmount, currency)}</span>
              {booking.pricing && (booking.pricing.taxAmount > 0 || booking.pricing.serviceFeeAmount > 0) && (
                <span className="text-xs text-elara-muted">
                  {' '}
                  (Room {formatCurrency(booking.pricing.roomSubtotal, currency)}
                  {booking.pricing.discountAmount > 0
                    ? ` − Promo ${booking.promo?.code} ${formatCurrency(booking.pricing.discountAmount, currency)}`
                    : ''}
                  {` + GST ${formatCurrency(booking.pricing.taxAmount, currency)} + Fee ${formatCurrency(booking.pricing.serviceFeeAmount, currency)}`}
                  )
                </span>
              )}
            </p>
            <p>
              Payment: {paymentStatusLabel[booking.paymentStatus] || 'Not applicable'}
            </p>
            {booking.status === 'CONFIRMED' && (
              <p className="text-xs">
                Confirmation email: <span className="font-medium">{booking.confirmationEmailStatus || 'PENDING'}</span> ·
                Reminder email: <span className="font-medium">{booking.reminderEmailStatus || 'PENDING'}</span>
              </p>
            )}
            {booking.cancellationPolicy?.summary && ['PENDING_PAYMENT', 'CONFIRMED'].includes(booking.status) && (
              <p className="text-xs text-elara-muted">{booking.cancellationPolicy.summary}</p>
            )}
            {booking.cancellation && (
              <p className="text-xs text-red-800">
                Cancelled on {formatDate(booking.cancellation.cancelledAt?.slice(0, 10))}
                {booking.cancellation.penaltyAmount > 0
                  ? ` · Policy fee: ${formatCurrency(booking.cancellation.penaltyAmount, currency)}`
                  : ' · Free cancellation'}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5">
            {holdActive && (
              <button
                type="button"
                onClick={() => continuePayment(booking)}
                disabled={activeBooking === booking.bookingId}
                className="rounded-sm bg-elara-forest px-4 py-2 text-sm text-white hover:bg-elara-forest/90 disabled:opacity-60"
              >
<<<<<<< HEAD
                {activeBooking === booking.bookingId
                  ? 'Demo payment is open…'
                  : booking.paymentStatus === 'FAILED'
                    ? 'Retry demo payment'
                    : 'Continue to demo payment'}
              </button>
            )}
            {canModify && (
              <button
                type="button"
                onClick={() => setModifyingBooking(booking)}
                disabled={activeBooking === booking.bookingId}
                className="rounded-sm border border-elara-forest/30 px-3.5 py-2 text-sm text-elara-forest hover:bg-elara-ivory disabled:opacity-60"
              >
                Modify stay
=======
                {activeBooking === booking.bookingId ? 'Checkout is open…' : 'Continue to Test Mode payment'}
>>>>>>> d92f51e673259feaa7407e4eb43332b526e427e6
              </button>
            )}
            <button
              type="button"
              onClick={() => openInvoice(booking)}
              disabled={activeBooking === booking.bookingId}
              className="rounded-sm border border-elara-forest/30 px-3.5 py-2 text-sm text-elara-dark hover:bg-elara-ivory disabled:opacity-60"
            >
              View invoice
            </button>
            {booking.status === 'CONFIRMED' && booking.guest?.email && (
              <>
                <button
                  type="button"
                  onClick={() => handleResendConfirmation(booking)}
                  disabled={activeBooking === booking.bookingId}
                  className="rounded-sm border border-elara-forest/20 px-3 py-2 text-xs text-elara-muted hover:text-elara-dark disabled:opacity-60"
                >
                  Resend confirmation
                </button>
                <button
                  type="button"
                  onClick={() => handleSendReminder(booking)}
                  disabled={activeBooking === booking.bookingId}
                  className="rounded-sm border border-elara-forest/20 px-3 py-2 text-xs text-elara-muted hover:text-elara-dark disabled:opacity-60"
                >
                  Send reminder
                </button>
              </>
            )}
            {((booking.status === 'CONFIRMED' && booking.checkIn > today()) ||
              booking.status === 'PENDING_PAYMENT') && (
              <button
                type="button"
                onClick={() => cancelStay(booking)}
                disabled={activeBooking === booking.bookingId}
                className="rounded-sm border border-red-300 px-3.5 py-2 text-sm text-red-800 hover:bg-red-50 disabled:opacity-60"
              >
                {activeBooking === booking.bookingId ? 'Working…' : 'Cancel booking'}
              </button>
            )}
          </div>
        </div>

        {holdActive && booking.paymentStatus === 'FAILED' && (
          <p className="mt-3 rounded-sm border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
            Last demo payment attempt failed. Your room hold remains active until{' '}
            {new Date(booking.holdExpiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
            Click &ldquo;Retry demo payment&rdquo; to start a fresh attempt.
          </p>
        )}

        <div className="mt-4">
          <button
            type="button"
            onClick={() => toggleTimeline(booking.bookingId)}
            aria-expanded={showTimeline}
            className="text-xs font-medium text-elara-forest underline underline-offset-4"
          >
            {showTimeline ? 'Hide status timeline' : `View status timeline (${booking.timeline?.length || 0})`}
          </button>
          {showTimeline && (
            <div className="mt-3 rounded-sm bg-elara-ivory/60 p-4">
              <BookingTimeline timeline={booking.timeline} />
            </div>
          )}
        </div>
      </article>
    );
  };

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
        <section className="grid gap-6 rounded-sm border elara-hairline bg-white p-5 sm:p-8 lg:grid-cols-[minmax(15rem,0.75fr)_minmax(0,1.35fr)]">
          <aside className="rounded-sm bg-elara-dark p-6 text-center text-elara-ivory">
            <div className="mx-auto flex h-36 w-36 items-center justify-center overflow-hidden rounded-full border-4 border-elara-gold/70 bg-elara-forest font-display text-5xl text-elara-gold shadow-[0_14px_35px_rgba(0,0,0,0.22)]">
              {photoPreview || user.profilePhotoUrl ? <img src={photoPreview || user.profilePhotoUrl} alt="Profile preview" className="h-full w-full object-cover" /> : initials(user)}
            </div>
            <p className="mt-5 font-display text-2xl">{user.firstName} {user.lastName}</p>
            <p className="mt-1 break-words text-sm text-elara-ivory/70">{user.email || 'Guest account'}</p>
            <p className="mt-5 inline-flex items-center gap-2 text-xs text-elara-gold"><span className="h-2 w-2 rounded-full bg-elara-gold" />{user.emailVerified ? 'Verified account' : 'Verification pending'}</p>
            <div className="mt-6 flex flex-col gap-2">
              <input ref={photoInputRef} type="file" accept={photoTypes.join(',')} onChange={selectPhoto} className="sr-only" />
              <Button type="button" variant="gold" size="md" className="w-full" onClick={() => photoInputRef.current?.click()} disabled={photoBusy}>{user.profilePhotoUrl ? 'Change photo' : 'Add photo'}</Button>
              {photoFile && <Button type="button" variant="outline" size="md" className="w-full border-elara-ivory/40 text-elara-ivory hover:bg-elara-ivory/10" onClick={savePhoto} disabled={photoBusy}>{photoBusy ? 'Saving…' : 'Save photo'}</Button>}
              {user.profilePhotoUrl && !photoFile && <button type="button" className="py-2 text-sm text-elara-ivory/70 underline underline-offset-4 hover:text-elara-gold" onClick={() => setConfirmRemove(true)} disabled={photoBusy}>Remove photo</button>}
            </div>
            <p className="mt-5 text-xs leading-relaxed text-elara-ivory/55">JPEG, PNG, WebP or AVIF · up to 5 MB</p>
          </aside>
          <div>
          <h2 className="font-display text-2xl text-elara-dark">Account Security &amp; Contact Information</h2>
          <h3 className="mt-6 font-display text-xl text-elara-dark">Personal details</h3>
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
            <div className="block text-sm text-elara-muted">
              <span>Email address</span>
              <p className="mt-1.5 rounded-sm border border-elara-forest/10 bg-elara-ivory px-3 py-2.5 text-elara-dark">
                {maskEmail(user.email)}
              </p>
              <span className="mt-1 inline-block text-xs">{user.emailVerified ? 'Verified' : 'Not verified'}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <label className="block text-sm text-elara-muted">
                {user.email ? 'New email address' : 'Add email address'}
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
                disabled={!newEmail.trim() || !currentPassword || savingProfile || sendingContact || resendCountdown > 0}
                onClick={(event) => sendContactCode(event, 'email')}
              >
                {sendingContact ? 'Sending…' : user.email ? 'Change email' : 'Add email'}
              </Button>
            </div>
            {pendingContact === 'email' && (
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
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
                <Button type="button" variant="outline" size="sm" className="self-end" onClick={(event) => verifyContactCode(event, 'email')} disabled={verifyingContact}>
                  {verifyingContact ? 'Verifying…' : 'Confirm email'}
                </Button>
              </div>
            )}
            <div className="block text-sm text-elara-muted">
              <span>Mobile number</span>
              <p className="mt-1.5 rounded-sm border border-elara-forest/10 bg-elara-ivory px-3 py-2.5 text-elara-dark">
                {maskPhone(user.phoneNumber)}
              </p>
              <span className="mt-1 inline-block text-xs">{user.phoneVerified ? 'Verified' : 'Not verified'}</span>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <label className="block text-sm text-elara-muted">
                  {user.phoneNumber ? 'New mobile number' : 'Add mobile number'}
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
                  disabled={!newPhoneNumber.trim() || !currentPassword || savingProfile || sendingContact || resendCountdown > 0}
                  onClick={(event) => sendContactCode(event, 'phone')}
                >
                  {sendingContact ? 'Sending…' : user.phoneNumber ? 'Change mobile' : 'Add mobile'}
                </Button>
              </div>
              {pendingContact === 'phone' && (
                <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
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
                  <Button type="button" variant="outline" size="sm" className="self-end" onClick={(event) => verifyContactCode(event, 'phone')} disabled={verifyingContact}>
                    {verifyingContact ? 'Verifying…' : 'Confirm mobile'}
                  </Button>
                </div>
              )}
            </div>
            <label className="block text-sm text-elara-muted">
              Current password (required to change contact information)
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                className="mt-1.5 w-full rounded-sm border border-elara-forest/20 px-3 py-2.5 text-elara-dark"
              />
            </label>
            {resendCountdown > 0 && (
              <p role="status" className="text-sm text-elara-muted">
                You can request another verification code in {resendCountdown} seconds.
              </p>
            )}
            <Button type="submit" variant="primary" size="md" disabled={savingProfile}>
              {savingProfile ? 'Saving…' : 'Save profile'}
            </Button>
          </form>
          </div>
        </section>
      ) : (
        <section className="rounded-sm border elara-hairline bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl text-elara-dark">Your bookings</h2>
              <p className="mt-1 text-sm text-elara-muted">
                Simulated Razorpay payments use Test Mode only. No real money is charged.
              </p>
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
      {confirmRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-elara-dark/60 p-4" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="remove-photo-title" className="w-full max-w-md rounded-sm bg-elara-ivory p-6 shadow-2xl">
            <h2 id="remove-photo-title" className="font-display text-2xl text-elara-dark">Remove profile photo?</h2>
            <p className="mt-3 text-sm leading-relaxed text-elara-muted">Your account will use your initials until you add another photo.</p>
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => setConfirmRemove(false)} disabled={photoBusy}>Keep photo</Button>
              <Button type="button" variant="primary" onClick={deletePhoto} disabled={photoBusy}>{photoBusy ? 'Removing…' : 'Remove photo'}</Button>
            </div>
          </div>
        </div>
      )}
      {invoiceModal && (
        <BookingInvoiceModal invoice={invoiceModal} onClose={() => setInvoiceModal(null)} />
      )}
      {modifyingBooking && (
        <BookingModifyModal
          booking={modifyingBooking}
          onClose={() => setModifyingBooking(null)}
          onUpdated={(updated) => {
            setBookings((items) =>
              items.map((item) => (item.bookingId === updated.bookingId ? updated : item))
            );
            setModifyingBooking(null);
            setNotice('Your booking has been updated.');
          }}
        />
      )}
    </div>
  );
}

export default GuestAccountPage;
