import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { EyeIcon, EyeSlashIcon } from '@phosphor-icons/react';
import Button from '../../components/common/Button.jsx';
import OtpCodeInput from '../../components/common/OtpCodeInput.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';
import ConfirmActionDialog from '../../components/admin/ConfirmActionDialog.jsx';
import RazorpayBadge from '../../components/common/RazorpayBadge.jsx';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  cancelBooking,
  getBookingInvoice,
  getMyBookings,
  resendBookingConfirmation,
  retryBookingPayment,
  sendBookingReminder,
  verifyBookingPayment,
} from '../../services/api/bookingsService.js';
import BookingInvoiceModal from '../../components/booking/BookingInvoiceModal.jsx';
import BookingModifyModal from '../../components/booking/BookingModifyModal.jsx';
import BookingTimeline from '../../components/booking/BookingTimeline.jsx';
import ProfilePhotoEditorModal from '../../components/account/ProfilePhotoEditorModal.jsx';
import { openRazorpayCheckout } from '../../services/payments/razorpayCheckout.js';
import {
  changeCurrentPassword,
  requestEmailChange,
  requestPhoneChange,
  resendRegistrationOtp,
  updateCurrentProfile,
  verifyEmailChange,
  verifyPhoneChange,
  verifyRegistrationContact,
  uploadProfilePhoto,
  removeProfilePhoto,
} from '../../services/api/authService.js';
import { formatCurrency, formatDateDDMMYYYY, getTodayISODate } from '../../utils/formatters.js';

const today = () => getTodayISODate('Asia/Kolkata');
const formatDate = formatDateDDMMYYYY;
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
  CAPTURED: 'Successful',
  EXPIRED: 'Expired',
  PARTIALLY_PAID: 'Partially Paid',
};

function GuestAccountPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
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
  const [contactPasswordPrompt, setContactPasswordPrompt] = useState('');
  const [pendingVerification, setPendingVerification] = useState('');
  const [verifyExistingCode, setVerifyExistingCode] = useState('');
  const [sendingVerification, setSendingVerification] = useState(false);
  const [confirmingVerification, setConfirmingVerification] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newPhoneNumber, setNewPhoneNumber] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPasswords, setShowPasswords] = useState({
    next: false,
    confirm: false,
  });
  const [changingPassword, setChangingPassword] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [activeBooking, setActiveBooking] = useState('');
  const [invoiceModal, setInvoiceModal] = useState(null);
  const [modifyingBooking, setModifyingBooking] = useState(null);
  const [expandedTimelines, setExpandedTimelines] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoNaturalSize, setPhotoNaturalSize] = useState(null);
  const [photoEditorOpen, setPhotoEditorOpen] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [cancelConfirmBooking, setCancelConfirmBooking] = useState(null);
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
      setPhotoNaturalSize({
        width: image.naturalWidth || 600,
        height: image.naturalHeight || 600,
      });
      setPhotoEditorOpen(true);
    };
    image.onerror = () => {
      URL.revokeObjectURL(nextUrl);
      setError('This image could not be previewed. Choose another file.');
    };
    image.src = nextUrl;
  };

  const closePhotoEditor = () => {
    if (photoBusy) return;
    setPhotoEditorOpen(false);
    setPhotoPreview('');
    setPhotoNaturalSize(null);
  };

  const savePhoto = async (croppedFile) => {
    if (!croppedFile) return;
    setPhotoBusy(true); setError(''); setNotice('');
    try {
      await uploadProfilePhoto(croppedFile);
      await refreshUser();
      setPhotoEditorOpen(false);
      setPhotoPreview('');
      setPhotoNaturalSize(null);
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
      setContactPasswordPrompt('');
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

  const sendVerifyExistingCode = async (type) => {
    setError('');
    setNotice('');
    setSendingVerification(true);
    try {
      const result = await resendRegistrationOtp({
        channel: type === 'email' ? 'email' : 'sms',
        contact: type === 'email' ? user.email : user.phoneNumber,
      });
      setPendingVerification(type);
      setVerifyExistingCode('');
      setResendCountdown(result.resendAfterSeconds || 0);
      setNotice(
        type === 'email'
          ? 'A verification code was sent to your email address.'
          : 'A verification code was sent to your mobile number.'
      );
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'A verification code could not be requested.');
    } finally {
      setSendingVerification(false);
    }
  };

  const confirmVerifyExistingCode = async (event) => {
    event.preventDefault();
    if (!pendingVerification) return;
    setError('');
    setNotice('');
    setConfirmingVerification(true);
    try {
      await verifyRegistrationContact({
        channel: pendingVerification === 'email' ? 'email' : 'sms',
        contact: pendingVerification === 'email' ? user.email : user.phoneNumber,
        code: verifyExistingCode.trim(),
      });
      await refreshUser();
      const verifiedType = pendingVerification;
      setPendingVerification('');
      setVerifyExistingCode('');
      setResendCountdown(0);
      setNotice(verifiedType === 'email' ? 'Email address verified.' : 'Mobile number verified.');
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'The verification code could not be confirmed.');
    } finally {
      setConfirmingVerification(false);
    }
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!passwordForm.currentPassword) {
      setError('Enter your current password.');
      return;
    }
    if (!passwordForm.newPassword) {
      setError('Enter a new password.');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setChangingPassword(true);
    try {
      const result = await changeCurrentPassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await refreshUser();
      navigate(ROUTES.LOGIN, {
        replace: true,
        state: { message: result.message || 'Password updated. Sign in again to continue.' },
      });
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Password could not be updated.');
    } finally {
      setChangingPassword(false);
    }
  };

  const cancelStay = (booking) => {
    setCancelConfirmBooking(booking);
  };

  const confirmCancelStay = async () => {
    const booking = cancelConfirmBooking;
    if (!booking) return;
    setActiveBooking(booking.bookingId);
    setError('');
    setNotice('');
    try {
      const updated = await cancelBooking(booking.bookingId);
      setBookings((items) =>
        items.map((item) => (item.bookingId === updated.bookingId ? updated : item))
      );
      setCancelConfirmBooking(null);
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
          setNotice('Payment received and booking confirmed.');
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
          'Payment could not be started.'
      );
      setActiveBooking('');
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
      <article key={booking.bookingId} className="rounded-xl border elara-hairline bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="font-display text-2xl text-elara-dark">{booking.roomName}</h3>
              <span className="rounded-full bg-elara-forest/10 px-3 py-1 font-ui text-xs font-medium text-elara-forest">
                {bookingStatusLabel[booking.status] || booking.status}
              </span>
            </div>
            <p className="mt-1.5 text-sm text-elara-muted">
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
          <div className="sm:text-right">
            <p className="font-display text-2xl text-elara-dark">{formatCurrency(totalAmount, currency)}</p>
            <p className="mt-0.5 text-xs text-elara-muted">
              {booking.nights.length} {booking.nights.length === 1 ? 'night' : 'nights'} · Payment: {paymentStatusLabel[booking.paymentStatus] || 'Pending'}
            </p>
            {Number(booking.amountDueMinorUnits || 0) > 0 && (
              <p className="mt-1 text-xs font-medium text-amber-900">
                Due amount: {formatCurrency(booking.amountDueMinorUnits / 100, currency)}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t elara-hairline pt-4">
          <div className="space-y-1 text-xs text-elara-muted">
            <p>
              Reference <span className="font-medium text-elara-dark">{booking.bookingId.slice(0, 8).toUpperCase()}</span>
              {booking.invoiceId && <span> · Invoice {booking.invoiceId}</span>}
            </p>
            {(booking.razorpayTransactionId || booking.razorpayPaymentId) && (
              <p>
                Razorpay transaction ID{' '}
                <span className="font-mono font-medium text-elara-dark">
                  {booking.razorpayTransactionId || booking.razorpayPaymentId}
                </span>
              </p>
            )}
            {booking.pricing && (booking.pricing.taxAmount > 0 || booking.pricing.serviceFeeAmount > 0) && (
              <p>
                Room {formatCurrency(booking.pricing.roomSubtotal, currency)}
                {booking.pricing.discountAmount > 0
                  ? ` − Promo ${booking.promo?.code} ${formatCurrency(booking.pricing.discountAmount, currency)}`
                  : ''}
                {` + GST ${formatCurrency(booking.pricing.taxAmount, currency)} + Fee ${formatCurrency(booking.pricing.serviceFeeAmount, currency)}`}
              </p>
            )}
            {booking.cancellationPolicy?.summary && ['PENDING_PAYMENT', 'CONFIRMED'].includes(booking.status) && (
              <p>{booking.cancellationPolicy.summary}</p>
            )}
            {booking.cancellation && (
              <p className="text-red-800">
                Cancelled on {formatDate(booking.cancellation.cancelledAt?.slice(0, 10))}
                {booking.cancellation.penaltyAmount > 0
                  ? ` · Policy fee ${formatCurrency(booking.cancellation.penaltyAmount, currency)}`
                  : ' · Free cancellation'}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {holdActive && (
              <div className="flex flex-col items-start gap-2">
                <RazorpayBadge />
                <button
                  type="button"
                  onClick={() => continuePayment(booking)}
                  disabled={activeBooking === booking.bookingId}
                  className="rounded-lg bg-elara-forest px-4 py-2 font-ui text-sm font-medium text-white transition-colors hover:bg-elara-dark disabled:opacity-60"
                >
                  {activeBooking === booking.bookingId
                    ? 'Checkout is open…'
                    : booking.paymentStatus === 'FAILED'
                      ? 'Retry payment'
                      : 'Continue to payment'}
                </button>
              </div>
            )}
            {canModify && (
              <button
                type="button"
                onClick={() => setModifyingBooking(booking)}
                disabled={activeBooking === booking.bookingId}
                className="rounded-lg border border-elara-forest/25 px-3.5 py-2 font-ui text-sm font-medium text-elara-forest transition-colors hover:bg-elara-ivory disabled:opacity-60"
              >
                Modify stay
              </button>
            )}
            <button
              type="button"
              onClick={() => openInvoice(booking)}
              disabled={activeBooking === booking.bookingId}
              className="rounded-lg border border-elara-forest/20 px-3.5 py-2 font-ui text-sm font-medium text-elara-dark transition-colors hover:bg-elara-ivory disabled:opacity-60"
            >
              View invoice
            </button>
            {((booking.status === 'CONFIRMED' && booking.checkIn > today()) ||
              booking.status === 'PENDING_PAYMENT') && (
              <button
                type="button"
                onClick={() => cancelStay(booking)}
                disabled={activeBooking === booking.bookingId}
                className="rounded-lg border border-red-200 px-3.5 py-2 font-ui text-sm font-medium text-red-800 transition-colors hover:bg-red-50 disabled:opacity-60"
              >
                {activeBooking === booking.bookingId ? 'Working…' : 'Cancel booking'}
              </button>
            )}
          </div>
        </div>

        {holdActive && booking.paymentStatus === 'FAILED' && (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            Last payment attempt failed. Your room hold remains active until{' '}
            {new Date(booking.holdExpiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
            Click &ldquo;Retry payment&rdquo; to start a fresh attempt.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => toggleTimeline(booking.bookingId)}
            aria-expanded={showTimeline}
            className="text-xs font-medium text-elara-forest underline underline-offset-4"
          >
            {showTimeline ? 'Hide status timeline' : `View status timeline (${booking.timeline?.length || 0})`}
          </button>
          {booking.status === 'CONFIRMED' && booking.guest?.email && (
            <div className="flex flex-wrap items-center gap-4 text-xs text-elara-muted">
              <button
                type="button"
                onClick={() => handleResendConfirmation(booking)}
                disabled={activeBooking === booking.bookingId}
                className="underline underline-offset-4 hover:text-elara-dark disabled:opacity-60"
              >
                Resend confirmation
              </button>
              <button
                type="button"
                onClick={() => handleSendReminder(booking)}
                disabled={activeBooking === booking.bookingId}
                className="underline underline-offset-4 hover:text-elara-dark disabled:opacity-60"
              >
                Send reminder
              </button>
            </div>
          )}
        </div>
        {showTimeline && (
          <div className="mt-3 rounded-lg bg-elara-ivory/70 p-4">
            <BookingTimeline timeline={booking.timeline} />
          </div>
        )}
      </article>
    );
  };

  return (
    <div className={invoiceModal ? 'mx-auto max-w-5xl print:max-w-none' : 'mx-auto max-w-5xl'}>
      <div className={invoiceModal ? 'space-y-8 print:hidden' : 'space-y-8 print:p-[12mm]'}>
      <header className="flex flex-col justify-between gap-5 border-b elara-hairline pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-ui text-sm font-medium text-elara-gold">Guest account</p>
          <h1 className="mt-1 font-display text-3xl leading-tight text-elara-dark sm:text-4xl">
            {currentView === 'profile'
              ? `Welcome back, ${user.firstName || 'Guest'}`
              : 'Your stays at Elara'}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-elara-muted">
            {currentView === 'profile'
              ? 'Manage your guest details, account security, and stay preferences.'
              : 'Review upcoming stays, manage reservations, and find your invoices.'}
          </p>
        </div>
        <nav
          aria-label="Account sections"
          className="inline-flex w-full rounded-lg bg-elara-cream/70 p-1 sm:w-fit"
        >
          {[
            ['profile', 'Profile'],
            ['bookings', 'Bookings'],
          ].map(([view, label]) => (
            <button
              key={view}
              type="button"
              onClick={() => setSearchParams(view === 'profile' ? {} : { view })}
              aria-current={currentView === view ? 'page' : undefined}
              className={`min-h-11 flex-1 rounded-md px-4 py-1.5 font-ui text-sm font-medium transition-colors sm:flex-none ${
                currentView === view
                  ? 'bg-white text-elara-dark shadow-sm'
                  : 'text-elara-muted hover:text-elara-dark'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" aria-live="polite" className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-900">
          {notice}
        </p>
      )}

      {currentView === 'profile' ? (
        <section className="grid gap-6 lg:grid-cols-[minmax(16rem,0.72fr)_minmax(0,1.4fr)]">
          <aside className="h-fit rounded-xl border border-elara-gold/35 bg-elara-forest p-6 text-center text-elara-ivory shadow-float">
            <div className="mx-auto flex h-32 w-32 items-center justify-center overflow-hidden rounded-full border-2 border-elara-gold/70 bg-elara-dark font-display text-4xl text-elara-ivory">
              {user.profilePhotoUrl ? <img src={user.profilePhotoUrl} alt={`${user.firstName || 'Guest'} profile photo`} width={128} height={128} className="h-full w-full object-cover" /> : initials(user)}
            </div>
            <p className="mt-4 font-display text-2xl text-elara-ivory">{user.firstName} {user.lastName}</p>
            <p className="mt-1 break-words text-sm text-elara-ivory/75">{user.email || 'Guest account'}</p>
            {(() => {
              const hasVerifiedContact = Boolean(user.emailVerified || user.phoneVerified);
              const isAccountActive = user.accountStatus
                ? user.accountStatus === 'ACTIVE'
                : hasVerifiedContact;
              return (
                <>
                  <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-elara-gold-light">
                    <span className={`h-2 w-2 rounded-full ${isAccountActive ? 'bg-emerald-600' : 'bg-elara-gold'}`} />
                    {isAccountActive ? 'Verified account' : 'Verification pending'}
                  </p>
                  {isAccountActive && ((user.email && !user.emailVerified) || (user.phoneNumber && !user.phoneVerified)) && (
                    <p className="mt-2 text-xs text-elara-ivory/70">
                      {!user.emailVerified && user.email
                        ? 'Email address not verified yet.'
                        : 'Mobile number not verified yet.'}
                    </p>
                  )}
                </>
              );
            })()}
            <div className="mt-6 flex flex-col gap-2">
              <input ref={photoInputRef} type="file" accept={photoTypes.join(',')} onChange={selectPhoto} className="sr-only" />
              <Button type="button" variant="outline-light" size="md" className="w-full" onClick={() => photoInputRef.current?.click()} disabled={photoBusy}>{user.profilePhotoUrl ? 'Change photo' : 'Add photo'}</Button>
              {user.profilePhotoUrl && <button type="button" className="py-2 text-xs text-elara-ivory/75 underline underline-offset-4 hover:text-white" onClick={() => setConfirmRemove(true)} disabled={photoBusy}>Remove photo</button>}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-elara-ivory/65">1:1 square · JPEG, PNG, WebP or AVIF, up to 5 MB</p>
          </aside>

          <div className="space-y-6">
            <form onSubmit={saveProfile} className="rounded-xl border elara-hairline bg-white p-6 shadow-card space-y-5">
              <div>
                <h2 className="font-display text-2xl text-elara-dark">Personal details</h2>
                <p className="mt-1 text-sm text-elara-muted">Name shown on your reservations and invoices.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  ['firstName', 'First name', 'given-name'],
                  ['lastName', 'Last name', 'family-name'],
                ].map(([field, label, autoComplete]) => (
                  <div key={field}>
                    <label htmlFor={`profile-${field}`} className="block font-ui text-xs font-medium text-elara-charcoal/80">
                      {label}
                    </label>
                    <input
                      id={`profile-${field}`}
                      name={field}
                      type="text"
                      autoComplete={autoComplete}
                      value={profile[field]}
                      onChange={(event) => setProfile({ ...profile, [field]: event.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-elara-forest/20 bg-elara-ivory/40 px-3 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:bg-white focus:outline-none"
                      required
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="md" disabled={savingProfile}>
                  {savingProfile ? 'Saving…' : 'Save profile'}
                </Button>
              </div>
            </form>

            <div className="rounded-xl border elara-hairline bg-white p-6 shadow-card space-y-5">
              <div>
                <h2 className="font-display text-2xl text-elara-dark">Contact &amp; security</h2>
                <p className="mt-1 text-sm text-elara-muted">Verify your contact details or update your email and mobile number.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col justify-between gap-2.5 rounded-lg bg-elara-ivory/60 p-3.5 text-sm">
                  <div>
                    <span className="font-ui text-xs text-elara-muted">Email address</span>
                    <p className="mt-1 font-medium text-elara-dark">{maskEmail(user.email)}</p>
                    <span
                      className={`mt-1 inline-block text-xs font-medium ${
                        user.emailVerified ? 'text-emerald-800' : 'text-amber-800'
                      }`}
                    >
                      {user.emailVerified ? 'Verified' : user.email ? 'Not verified' : 'Not added'}
                    </span>
                  </div>
                  {user.email && !user.emailVerified && (
                    <div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={sendingVerification || confirmingVerification || resendCountdown > 0}
                        onClick={() => sendVerifyExistingCode('email')}
                      >
                        {sendingVerification && pendingVerification !== 'phone' ? 'Sending…' : 'Verify email'}
                      </Button>
                    </div>
                  )}
                </div>
                <div className="flex flex-col justify-between gap-2.5 rounded-lg bg-elara-ivory/60 p-3.5 text-sm">
                  <div>
                    <span className="font-ui text-xs text-elara-muted">Mobile number</span>
                    <p className="mt-1 font-medium text-elara-dark">{maskPhone(user.phoneNumber)}</p>
                    <span
                      className={`mt-1 inline-block text-xs font-medium ${
                        user.phoneVerified ? 'text-emerald-800' : 'text-amber-800'
                      }`}
                    >
                      {user.phoneVerified ? 'Verified' : user.phoneNumber ? 'Not verified' : 'Not added'}
                    </span>
                  </div>
                  {user.phoneNumber && !user.phoneVerified && (
                    <div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={sendingVerification || confirmingVerification || resendCountdown > 0}
                        onClick={() => sendVerifyExistingCode('phone')}
                      >
                        {sendingVerification && pendingVerification === 'phone' ? 'Sending…' : 'Verify mobile'}
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {pendingVerification && (
                <form
                  onSubmit={confirmVerifyExistingCode}
                  className="space-y-3 rounded-xl border elara-hairline bg-elara-ivory/50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="profile-verify-existing-code"
                      className="font-ui text-xs font-medium text-elara-dark"
                    >
                      {pendingVerification === 'email'
                        ? `Enter the 6-digit code sent to ${maskEmail(user.email)}`
                        : `Enter the 6-digit code sent to ${maskPhone(user.phoneNumber)}`}
                    </label>
                    <button
                      type="button"
                      className="text-xs text-elara-muted underline underline-offset-4 hover:text-elara-dark"
                      onClick={() => {
                        setPendingVerification('');
                        setVerifyExistingCode('');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                    <OtpCodeInput
                      id="profile-verify-existing-code"
                      name="verifyExistingCode"
                      value={verifyExistingCode}
                      onChange={setVerifyExistingCode}
                      disabled={confirmingVerification}
                      required
                      autoFocus
                      boxClassName="h-11"
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={confirmingVerification || verifyExistingCode.trim().length < 6}
                    >
                      {confirmingVerification
                        ? 'Verifying…'
                        : pendingVerification === 'email'
                          ? 'Confirm email verification'
                          : 'Confirm mobile verification'}
                    </Button>
                  </div>
                </form>
              )}

              <div className="grid gap-3 border-t elara-hairline pt-5 sm:grid-cols-[1fr_auto]">
                <div>
                  <label htmlFor="profile-new-email" className="block font-ui text-xs font-medium text-elara-charcoal/80">
                    {user.email ? 'New email address' : 'Add email address'}
                  </label>
                  <input
                    id="profile-new-email"
                    name="newEmail"
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    value={newEmail}
                    onChange={(event) => setNewEmail(event.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-elara-forest/20 bg-elara-ivory/40 px-3 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:bg-white focus:outline-none"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-end"
                  disabled={!newEmail.trim() || savingProfile || sendingContact || resendCountdown > 0}
                  onClick={() => {
                    setError('');
                    setCurrentPassword('');
                    setContactPasswordPrompt('email');
                  }}
                >
                  {user.email ? 'Change email' : 'Add email'}
                </Button>
              </div>
              {contactPasswordPrompt === 'email' && (
                <form
                  onSubmit={(event) => sendContactCode(event, 'email')}
                  className="space-y-3 rounded-xl border elara-hairline bg-elara-ivory/50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="profile-confirm-email-password" className="font-ui text-xs font-medium text-elara-dark">
                      Enter your password to confirm email change
                    </label>
                    <button
                      type="button"
                      className="text-xs text-elara-muted underline underline-offset-4 hover:text-elara-dark"
                      onClick={() => {
                        setContactPasswordPrompt('');
                        setCurrentPassword('');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                    <input
                      id="profile-confirm-email-password"
                      name="confirmEmailPassword"
                      type="password"
                      autoComplete="off"
                      placeholder="Password"
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                      className="w-full rounded-lg border border-elara-forest/20 bg-white px-3 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
                      required
                    />
                    <Button type="submit" variant="primary" size="sm" disabled={!currentPassword || sendingContact}>
                      {sendingContact ? 'Sending…' : 'Send code'}
                    </Button>
                  </div>
                </form>
              )}
              {pendingContact === 'email' && (
                <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                  <div>
                    <label htmlFor="profile-email-code" className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80">
                      Email verification code
                    </label>
                    <OtpCodeInput
                      id="profile-email-code"
                      name="emailCode"
                      label="Email verification code"
                      value={emailCode}
                      onChange={setEmailCode}
                      disabled={verifyingContact}
                      required
                      autoFocus
                      boxClassName="h-11"
                    />
                  </div>
                  <Button type="button" variant="outline" size="sm" className="self-end" onClick={(event) => verifyContactCode(event, 'email')} disabled={verifyingContact}>
                    {verifyingContact ? 'Verifying…' : 'Confirm email'}
                  </Button>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <div>
                  <label htmlFor="profile-new-phone" className="block font-ui text-xs font-medium text-elara-charcoal/80">
                    {user.phoneNumber ? 'New mobile number' : 'Add mobile number'}
                  </label>
                  <input
                    id="profile-new-phone"
                    name="newPhoneNumber"
                    type="tel"
                    autoComplete="tel"
                    value={newPhoneNumber}
                    onChange={(event) => setNewPhoneNumber(event.target.value)}
                    placeholder="+91 98765 43210"
                    className="mt-1.5 w-full rounded-lg border border-elara-forest/20 bg-elara-ivory/40 px-3 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:bg-white focus:outline-none"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-end"
                  disabled={!newPhoneNumber.trim() || savingProfile || sendingContact || resendCountdown > 0}
                  onClick={() => {
                    setError('');
                    setCurrentPassword('');
                    setContactPasswordPrompt('phone');
                  }}
                >
                  {user.phoneNumber ? 'Change mobile' : 'Add mobile'}
                </Button>
              </div>
              {contactPasswordPrompt === 'phone' && (
                <form
                  onSubmit={(event) => sendContactCode(event, 'phone')}
                  className="space-y-3 rounded-xl border elara-hairline bg-elara-ivory/50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="profile-confirm-phone-password" className="font-ui text-xs font-medium text-elara-dark">
                      Enter your password to confirm mobile change
                    </label>
                    <button
                      type="button"
                      className="text-xs text-elara-muted underline underline-offset-4 hover:text-elara-dark"
                      onClick={() => {
                        setContactPasswordPrompt('');
                        setCurrentPassword('');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                    <input
                      id="profile-confirm-phone-password"
                      name="confirmPhonePassword"
                      type="password"
                      autoComplete="off"
                      placeholder="Password"
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                      className="w-full rounded-lg border border-elara-forest/20 bg-white px-3 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
                      required
                    />
                    <Button type="submit" variant="primary" size="sm" disabled={!currentPassword || sendingContact}>
                      {sendingContact ? 'Sending…' : 'Send code'}
                    </Button>
                  </div>
                </form>
              )}
              {pendingContact === 'phone' && (
                <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                  <div>
                    <label htmlFor="profile-phone-code" className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80">
                      Mobile verification code
                    </label>
                    <OtpCodeInput
                      id="profile-phone-code"
                      name="phoneCode"
                      label="Mobile verification code"
                      value={phoneCode}
                      onChange={setPhoneCode}
                      disabled={verifyingContact}
                      required
                      autoFocus
                      boxClassName="h-11"
                    />
                  </div>
                  <Button type="button" variant="outline" size="sm" className="self-end" onClick={(event) => verifyContactCode(event, 'phone')} disabled={verifyingContact}>
                    {verifyingContact ? 'Verifying…' : 'Confirm mobile'}
                  </Button>
                </div>
              )}

              {resendCountdown > 0 && (
                <p role="status" className="text-sm text-elara-muted">
                  You can request another verification code in {resendCountdown} seconds.
                </p>
              )}
            </div>

            <form onSubmit={handleChangePassword} className="rounded-xl border elara-hairline bg-white p-6 shadow-card space-y-5">
              <div>
                <h2 className="font-display text-2xl text-elara-dark">Change password</h2>
                <p className="mt-1 text-sm text-elara-muted">
                  Update your password. For security, changing your password signs out active sessions.
                </p>
              </div>
              <div className="space-y-4">
                <div className="sm:max-w-md">
                  <label
                    htmlFor="account-currentPassword"
                    className="block font-ui text-xs font-medium text-elara-charcoal/80"
                  >
                    Current password
                  </label>
                  <input
                    id="account-currentPassword"
                    name="currentPassword"
                    type="password"
                    autoComplete="off"
                    value={passwordForm.currentPassword}
                    onChange={(event) =>
                      setPasswordForm((prev) => ({ ...prev, currentPassword: event.target.value }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-elara-forest/20 bg-elara-ivory/40 px-3 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:bg-white focus:outline-none"
                    required
                  />
                </div>
                {[
                  ['newPassword', 'next', 'New password', 'new-password'],
                  ['confirmPassword', 'confirm', 'Confirm new password', 'new-password'],
                ].map(([field, toggleKey, label, autoComplete]) => (
                  <div key={field} className="sm:max-w-md">
                    <label
                      htmlFor={`account-${field}`}
                      className="block font-ui text-xs font-medium text-elara-charcoal/80"
                    >
                      {label}
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id={`account-${field}`}
                        name={field}
                        type={showPasswords[toggleKey] ? 'text' : 'password'}
                        autoComplete={autoComplete}
                        value={passwordForm[field]}
                        onChange={(event) =>
                          setPasswordForm((prev) => ({ ...prev, [field]: event.target.value }))
                        }
                        className="w-full rounded-lg border border-elara-forest/20 bg-elara-ivory/40 px-3 py-2.5 pr-11 text-sm text-elara-dark focus:border-elara-forest/60 focus:bg-white focus:outline-none"
                        required
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowPasswords((prev) => ({ ...prev, [toggleKey]: !prev[toggleKey] }))
                        }
                        aria-label={showPasswords[toggleKey] ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
                        aria-pressed={showPasswords[toggleKey]}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-elara-muted hover:text-elara-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
                      >
                        {showPasswords[toggleKey] ? (
                          <EyeSlashIcon className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <EyeIcon className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
                <p className="text-xs text-elara-muted">
                  Use up to 128 characters with at least three character types: lowercase, uppercase, number, or symbol.
                </p>
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="md" disabled={changingPassword}>
                  {changingPassword ? 'Updating…' : 'Update password'}
                </Button>
              </div>
            </form>
          </div>
        </section>
      ) : (
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl text-elara-dark">Your bookings</h2>
              <p className="mt-1 text-sm text-elara-muted">
                Manage your upcoming stays, invoices, and reservation history.
              </p>
            </div>
            <Button to={ROUTES.ROOMS} variant="outline" size="sm">
              Browse rooms
            </Button>
          </div>

          {!loadingBookings && bookings.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ['Upcoming stays', upcoming.length],
                ['Previous reservations', history.length],
                ['Total reservations', bookings.length],
              ].map(([label, count]) => (
                <article key={label} className="rounded-xl border elara-hairline bg-white p-4 shadow-card">
                  <p className="font-ui text-xs font-medium text-elara-muted">{label}</p>
                  <p className="mt-1 font-display text-3xl text-elara-dark">{count}</p>
                </article>
              ))}
            </div>
          )}

          {loadingBookings ? (
            <LoadingSkeleton rows={3} label="Loading your stays…" />
          ) : bookings.length === 0 ? (
            <div className="rounded-xl border elara-hairline bg-white py-12 text-center shadow-card">
              <p className="font-display text-xl text-elara-dark">No bookings yet</p>
              <p className="mt-2 text-sm text-elara-muted">Choose your dates and find a room for your next stay.</p>
              <Link to={ROUTES.ROOMS} className="mt-4 inline-block text-sm font-medium text-elara-forest underline">
                Explore available rooms
              </Link>
            </div>
          ) : (
            <div className="space-y-8">
              {upcoming.length > 0 && (
                <div className="space-y-4">
                  <h3 className="font-ui text-sm font-medium text-elara-muted">
                    Upcoming stays
                  </h3>
                  <div className="space-y-4">{upcoming.map(renderBooking)}</div>
                </div>
              )}
              {history.length > 0 && (
                <div className="space-y-4">
                  <h3 className="font-ui text-sm font-medium text-elara-muted">
                    Booking history
                  </h3>
                  <div className="space-y-4">{history.map(renderBooking)}</div>
                </div>
              )}
            </div>
          )}
        </section>
      )}
      </div>
      <ProfilePhotoEditorModal
        open={photoEditorOpen}
        imageSrc={photoPreview}
        naturalSize={photoNaturalSize}
        busy={photoBusy}
        onClose={closePhotoEditor}
        onChooseAnother={() => photoInputRef.current?.click()}
        onSave={savePhoto}
      />
      <ConfirmActionDialog
        open={confirmRemove}
        title="Remove profile photo?"
        description="Your account will use your initials until you add another photo."
        confirmLabel={photoBusy ? 'Removing…' : 'Remove photo'}
        cancelLabel="Keep photo"
        busy={photoBusy}
        onCancel={() => setConfirmRemove(false)}
        onConfirm={deletePhoto}
      />
      <ProfilePhotoEditorModal
        open={photoEditorOpen}
        imageSrc={photoPreview}
        naturalSize={photoNaturalSize}
        busy={photoBusy}
        onClose={closePhotoEditor}
        onChooseAnother={() => photoInputRef.current?.click()}
        onSave={savePhoto}
      />
      <ConfirmActionDialog
        open={Boolean(cancelConfirmBooking)}
        title={
          cancelConfirmBooking?.status === 'PENDING_PAYMENT'
            ? `Cancel payment hold at ${cancelConfirmBooking?.roomName}?`
            : `Cancel stay at ${cancelConfirmBooking?.roomName}?`
        }
        description={
          cancelConfirmBooking?.status === 'CONFIRMED' &&
          cancelConfirmBooking?.cancellationPolicy?.freeCancellationUntil &&
          new Date().toISOString() > cancelConfirmBooking.cancellationPolicy.freeCancellationUntil &&
          cancelConfirmBooking?.cancellationPolicy?.penaltyValue
            ? `Free cancellation window has passed. A policy fee of ${formatCurrency(
                cancelConfirmBooking.cancellationPolicy.penaltyValue,
                cancelConfirmBooking.currency || 'INR'
              )} applies.`
            : 'The reserved nights will be released immediately.'
        }
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        busy={Boolean(cancelConfirmBooking && activeBooking === cancelConfirmBooking.bookingId)}
        onCancel={() => setCancelConfirmBooking(null)}
        onConfirm={confirmCancelStay}
      />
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
            setNotice('Booking details are updated.');
          }}
        />
      )}
    </div>
  );
}

export default GuestAccountPage;
