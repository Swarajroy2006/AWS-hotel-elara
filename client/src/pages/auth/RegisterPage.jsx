import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { ROUTES } from '../../constants/routes.js';
import Button from '../../components/common/Button.jsx';
import {
  confirmGuestRegistration,
  registerGuest,
  resendEmailOtp,
  resendMobileOtp,
  verifyGuestPhone,
} from '../../services/api/authService.js';

function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phoneNumber: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [code, setCode] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [mobileDelivery, setMobileDelivery] = useState('disabled');
  const [emailVerified, setEmailVerified] = useState(false);
  const [serverError, setServerError] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!form.firstName.trim()) next.firstName = 'First name is required.';
    if (!form.lastName.trim()) next.lastName = 'Last name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    const phoneDigits = form.phoneNumber.replace(/\D/g, '');
    if (![10, 12].includes(phoneDigits.length)) {
      next.phoneNumber = 'Enter a valid Indian mobile number.';
    }
    if (form.password.length < 12) {
      next.password = 'Use at least 12 characters.';
    }
    if (form.confirmPassword !== form.password) {
      next.confirmPassword = 'Passwords do not match.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    setServerError('');
    try {
      const result = await registerGuest({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phoneNumber: form.phoneNumber.trim(),
        password: form.password,
      });
      setAwaitingCode(true);
      setMobileDelivery(result.mobileDelivery || 'disabled');
      setMessage(result.message);
    } catch (error) {
      const code = error.response?.data?.error?.code;
      setServerError(
        code === 'EMAIL_DELIVERY_UNAVAILABLE'
          ? 'Your account was created, but the email could not be delivered. Sign in to request another verification code.'
          : error.response?.data?.error?.message || 'Account creation failed. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setServerError('');
    try {
      const result = await confirmGuestRegistration({ email: form.email.trim(), code: code.trim() });
      setEmailVerified(true);
      if (mobileDelivery !== 'accepted') {
        setMessage(`${result.message} Mobile verification is pending SMS provider setup.`);
        navigate(ROUTES.LOGIN, { replace: true, state: { message: 'Your email is verified. Sign in to continue.' } });
      } else {
        setMessage(result.message);
      }
    } catch (error) {
      setServerError(
        error.response?.data?.error?.message || 'The verification code could not be confirmed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPhone = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setServerError('');
    try {
      await verifyGuestPhone({ email: form.email.trim(), code: phoneCode.trim() });
      navigate(ROUTES.LOGIN, { replace: true, state: { message: 'Your email and phone are verified.' } });
    } catch (error) {
      setServerError(
        error.response?.data?.error?.message || 'The mobile verification code could not be confirmed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async (resend) => {
    setServerError('');
    try {
      const result = await resend(form.email.trim());
      setMessage(result.message);
    } catch (error) {
      setServerError(
        error.response?.data?.error?.message || 'A verification code could not be requested.'
      );
    }
  };

  return (
    <div>
      <header className="mb-8">
        <p className="elara-eyebrow">Guest Profile</p>
        <h2 className="mt-2 font-display text-3xl text-elara-dark sm:text-4xl">
          Create Account
        </h2>
        <p className="mt-2 text-sm text-elara-muted">
          Register for streamlined suite reservations and bespoke stay preferences.
        </p>
      </header>

      {awaitingCode && emailVerified && mobileDelivery === 'accepted' ? (
        <form onSubmit={handleVerifyPhone} className="space-y-4">
          <p className="text-sm leading-relaxed text-elara-muted">
            Verify the mobile number for your account.
          </p>
          <label htmlFor="reg-phone-code" className="block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted">
            Mobile verification code
          </label>
          <input
            id="reg-phone-code"
            name="phone-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={phoneCode}
            onChange={(event) => setPhoneCode(event.target.value)}
            className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
            required
          />
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
            {submitting ? 'Verifying…' : 'Verify mobile number'}
          </Button>
          <button type="button" className="text-sm text-elara-forest underline" onClick={() => handleResend(resendMobileOtp)}>
            Resend mobile code
          </button>
        </form>
      ) : awaitingCode ? (
        <form onSubmit={handleConfirm} className="space-y-4">
          <p className="text-sm leading-relaxed text-elara-muted">{message}</p>
          <label htmlFor="reg-code" className="block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted">
            Verification code
          </label>
          <input
            id="reg-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            spellCheck={false}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
            required
          />
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
            {submitting ? 'Verifying…' : 'Verify account'}
          </Button>
          <button type="button" className="text-sm text-elara-forest underline" onClick={() => handleResend(resendEmailOtp)}>
            Resend email code
          </button>
        </form>
      ) : (
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="reg-phone"
              className="mb-1.5 block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted"
            >
              Indian mobile number
            </label>
            <input
              id="reg-phone"
              name="tel"
              type="tel"
              autoComplete="tel"
              value={form.phoneNumber}
              onChange={(event) => setForm({ ...form, phoneNumber: event.target.value })}
              placeholder="+91 98765 43210"
              className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
              required
            />
            {errors.phoneNumber && <p className="mt-1 text-xs text-red-700">{errors.phoneNumber}</p>}
          </div>

          <div>
            <label
              htmlFor="reg-first"
              className="mb-1.5 block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted"
            >
              First Name
            </label>
            <input
              id="reg-first"
              name="given-name"
              type="text"
              autoComplete="given-name"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
              required
            />
            {errors.firstName && <p className="mt-1 text-xs text-red-700">{errors.firstName}</p>}
          </div>

          <div>
            <label
              htmlFor="reg-last"
              className="mb-1.5 block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted"
            >
              Last Name
            </label>
            <input
              id="reg-last"
              name="family-name"
              type="text"
              autoComplete="family-name"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
              required
            />
            {errors.lastName && <p className="mt-1 text-xs text-red-700">{errors.lastName}</p>}
          </div>
        </div>

        <div>
          <label
            htmlFor="reg-email"
            className="mb-1.5 block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted"
          >
            Email Address
          </label>
          <input
            id="reg-email"
            name="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
            required
          />
          {errors.email && <p className="mt-1 text-xs text-red-700">{errors.email}</p>}
        </div>

        <div>
          <label
            htmlFor="reg-password"
            className="mb-1.5 block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="reg-password"
              name="new-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 pr-11 text-sm text-elara-dark"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((previous) => !previous)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-elara-muted hover:text-elara-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="mt-1 text-xs text-elara-muted">Use 12 or more characters and at least three character types.</p>
          {errors.password && <p className="mt-1 text-xs text-red-700">{errors.password}</p>}
        </div>

        <div>
          <label
            htmlFor="reg-confirm"
            className="mb-1.5 block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted"
          >
            Confirm Password
          </label>
          <div className="relative">
            <input
              id="reg-confirm"
              name="confirm-password"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 pr-11 text-sm text-elara-dark"
              required
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((previous) => !previous)}
              aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showConfirmPassword}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-elara-muted hover:text-elara-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
            >
              {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.confirmPassword && (
            <p className="mt-1 text-xs text-red-700">{errors.confirmPassword}</p>
          )}
        </div>

        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create Guest Account'}
        </Button>
      </form>
      )}
      {serverError && (
        <p role="alert" className="mt-4 rounded-sm border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {serverError}
        </p>
      )}

      <p className="mt-8 border-t elara-hairline pt-6 text-center text-sm text-elara-muted">
        Already have an account?{' '}
        <Link to={ROUTES.LOGIN} className="font-medium text-elara-forest hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

export default RegisterPage;

