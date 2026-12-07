import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EyeIcon, EyeSlashIcon } from '@phosphor-icons/react';
import { ROUTES } from '../../constants/routes.js';
import Button from '../../components/common/Button.jsx';
import { focusFirstInvalidField, getDescribedBy } from '../../utils/formAccessibility.js';
import {
  registerGuest,
  resendRegistrationOtp,
  verifyRegistrationContact,
} from '../../services/api/authService.js';

const emailDeliveryErrorCodes = new Set([
  'EMAIL_DELIVERY_DISABLED',
  'EMAIL_DELIVERY_UNAVAILABLE',
  'EMAIL_CONFIGURATION_ERROR',
  'EMAIL_DELIVERY_FAILED',
  'SMTP_AUTHENTICATION_FAILED',
  'SMTP_CONNECTION_FAILED',
]);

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
  const [primaryChannel, setPrimaryChannel] = useState('email');
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [code, setCode] = useState('');
  const [serverError, setServerError] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);

  useEffect(() => {
    if (resendCountdown <= 0) return undefined;
    const timer = setTimeout(() => setResendCountdown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!form.firstName.trim()) next.firstName = 'First name is required.';
    if (!form.lastName.trim()) next.lastName = 'Last name is required.';
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    const phoneDigits = form.phoneNumber.replace(/\D/g, '');
    if (form.phoneNumber.trim() && ![10, 12].includes(phoneDigits.length)) {
      next.phoneNumber = 'Enter a valid Indian mobile number.';
    }
    if (primaryChannel === 'email' && !form.email.trim()) next.email = 'Email is required.';
    if (primaryChannel === 'sms' && !form.phoneNumber.trim()) next.phoneNumber = 'Mobile number is required.';
    if (!form.password) next.password = 'Password is required.';
    if (form.confirmPassword !== form.password) {
      next.confirmPassword = 'Passwords do not match.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstInvalidField(
        {
          'reg-phone': next.phoneNumber,
          'reg-first': next.firstName,
          'reg-last': next.lastName,
          'reg-email': next.email,
          'reg-password': next.password,
          'reg-confirm': next.confirmPassword,
        },
        ['reg-phone', 'reg-first', 'reg-last', 'reg-email', 'reg-password', 'reg-confirm']
      );
      return;
    }

    setSubmitting(true);
    setServerError('');
    try {
      const payload = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        password: form.password,
        primaryChannel,
      };
      if (form.email.trim()) payload.email = form.email.trim();
      if (form.phoneNumber.trim()) payload.phoneNumber = form.phoneNumber.trim();
      const result = await registerGuest(payload);
      setAwaitingCode(true);
      setMessage(result.message);
      setResendCountdown(result.resendAfterSeconds || 0);
    } catch (error) {
      const errorCode = error.response?.data?.error?.code;
      if (primaryChannel === 'email' && emailDeliveryErrorCodes.has(errorCode)) {
        setAwaitingCode(true);
        setMessage('Your account was created, but we could not deliver the email code. Use Resend code to try again.');
        setResendCountdown(0);
        return;
      }
      setServerError(error.response?.data?.error?.message || 'Account creation failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setServerError('');
    try {
      const contact = primaryChannel === 'email' ? form.email.trim() : form.phoneNumber.trim();
      const result = await verifyRegistrationContact({
        channel: primaryChannel,
        contact,
        code: code.trim(),
      });
      navigate(ROUTES.LOGIN, {
        replace: true,
        state: { message: result.message || 'Your registration contact is verified. Sign in to continue.' },
      });
    } catch (error) {
      setServerError(
        error.response?.data?.error?.message || 'The verification code could not be confirmed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setServerError('');
    try {
      const contact = primaryChannel === 'email' ? form.email.trim() : form.phoneNumber.trim();
      const result = await resendRegistrationOtp({ channel: primaryChannel, contact });
      setMessage(result.message);
      setResendCountdown(result.resendAfterSeconds || 0);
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

      {awaitingCode ? (
        <form onSubmit={handleConfirm} noValidate className="space-y-4">
          <p role="status" aria-live="polite" className="text-sm leading-relaxed text-elara-muted">{message}</p>
          <label htmlFor="reg-code" className="block font-ui text-xs font-medium text-elara-charcoal/80">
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
            className="w-full rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
            required
          />
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
            {submitting ? 'Verifying…' : 'Verify registration'}
          </Button>
          <button
            type="button"
            className="text-sm text-elara-forest underline disabled:cursor-not-allowed disabled:opacity-60"
            onClick={handleResend}
            disabled={resendCountdown > 0}
          >
            {resendCountdown > 0 ? `Resend code in ${resendCountdown}s` : 'Resend code'}
          </button>
        </form>
      ) : (
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <fieldset>
          <legend className="mb-2 block font-ui text-xs font-medium text-elara-charcoal/80">
            Register with
          </legend>
          <div className="flex gap-5">
            {[
              ['email', 'Email'],
              ['sms', 'Mobile'],
            ].map(([channel, label]) => (
              <label key={channel} className="flex items-center gap-2 text-sm text-elara-dark">
                <input
                  type="radio"
                  name="primaryChannel"
                  value={channel}
                  checked={primaryChannel === channel}
                  onChange={() => setPrimaryChannel(channel)}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="reg-phone"
              className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80"
            >
              Mobile number {primaryChannel === 'sms' ? '' : '(optional)'}
            </label>
            <input
              id="reg-phone"
              name="tel"
              type="tel"
              autoComplete="tel"
              value={form.phoneNumber}
              onChange={(event) => setForm({ ...form, phoneNumber: event.target.value })}
              placeholder="+91 98765 43210"
              aria-invalid={Boolean(errors.phoneNumber)}
              aria-describedby={errors.phoneNumber ? 'reg-phone-error' : undefined}
              className="w-full rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
              required={primaryChannel === 'sms'}
            />
            {errors.phoneNumber && (
              <p id="reg-phone-error" className="mt-1 text-xs text-red-700">{errors.phoneNumber}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-first"
              className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80"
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
              aria-invalid={Boolean(errors.firstName)}
              aria-describedby={errors.firstName ? 'reg-first-error' : undefined}
              className="w-full rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
              required
            />
            {errors.firstName && (
              <p id="reg-first-error" className="mt-1 text-xs text-red-700">{errors.firstName}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-last"
              className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80"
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
              aria-invalid={Boolean(errors.lastName)}
              aria-describedby={errors.lastName ? 'reg-last-error' : undefined}
              className="w-full rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
              required
            />
            {errors.lastName && (
              <p id="reg-last-error" className="mt-1 text-xs text-red-700">{errors.lastName}</p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="reg-email"
            className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80"
          >
            Email Address {primaryChannel === 'email' ? '' : '(optional)'}
          </label>
          <input
            id="reg-email"
            name="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'reg-email-error' : undefined}
            className="w-full rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
            required={primaryChannel === 'email'}
          />
          {errors.email && (
            <p id="reg-email-error" className="mt-1 text-xs text-red-700">{errors.email}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="reg-password"
            className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80"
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
              aria-invalid={Boolean(errors.password)}
              aria-describedby={getDescribedBy('reg-password-help', errors.password && 'reg-password-error')}
              className="w-full rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2.5 pr-11 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((previous) => !previous)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-elara-muted hover:text-elara-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
            >
              {showPassword ? <EyeSlashIcon className="h-4 w-4" aria-hidden="true" /> : <EyeIcon className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
          <p id="reg-password-help" className="mt-1 text-xs text-elara-muted">Use at least three character types.</p>
          {errors.password && (
            <p id="reg-password-error" className="mt-1 text-xs text-red-700">{errors.password}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="reg-confirm"
            className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80"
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
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={errors.confirmPassword ? 'reg-confirm-error' : undefined}
              className="w-full rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2.5 pr-11 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
              required
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((previous) => !previous)}
              aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showConfirmPassword}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-elara-muted hover:text-elara-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
            >
              {showConfirmPassword ? <EyeSlashIcon className="h-4 w-4" aria-hidden="true" /> : <EyeIcon className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
          {errors.confirmPassword && (
            <p id="reg-confirm-error" className="mt-1 text-xs text-red-700">{errors.confirmPassword}</p>
          )}
        </div>

        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create Guest Account'}
        </Button>
      </form>
      )}
      {serverError && (
        <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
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

