import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircleIcon,
  DeviceMobileIcon,
  EnvelopeIcon,
  EyeIcon,
  EyeSlashIcon,
  KeyIcon,
  LockSimpleIcon,
  SpinnerGapIcon,
  UserIcon,
} from '@phosphor-icons/react';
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

  const updateField = (field) => (event) => {
    const { value } = event.target;
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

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
          'reg-first': next.firstName,
          'reg-last': next.lastName,
          'reg-email': next.email,
          'reg-phone': next.phoneNumber,
          'reg-password': next.password,
          'reg-confirm': next.confirmPassword,
        },
        ['reg-first', 'reg-last', 'reg-email', 'reg-phone', 'reg-password', 'reg-confirm']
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
    if (!code.trim()) {
      setErrors({ code: 'Enter the verification code.' });
      document.getElementById('reg-code')?.focus();
      return;
    }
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

  const inputBaseClass =
    'h-[42px] w-full rounded-lg border border-elara-forest/20 bg-white pr-3.5 text-sm text-elara-dark transition-colors focus:border-elara-forest focus:outline-none focus:ring-2 focus:ring-elara-forest/10';

  return (
    <div>
      <header className="mb-5">
        <p className="elara-eyebrow">Guest Profile</p>
        <h2 className="mt-1.5 font-display text-3xl text-elara-dark sm:text-4xl">
          {awaitingCode ? 'Verify Contact' : 'Create Account'}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-elara-muted">
          {awaitingCode
            ? `Enter the verification code sent to your ${primaryChannel === 'email' ? 'email address' : 'mobile number'}.`
            : 'Register for streamlined suite reservations and bespoke stay preferences.'}
        </p>
      </header>

      {awaitingCode ? (
        <form onSubmit={handleConfirm} noValidate className="space-y-4">
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm leading-relaxed text-emerald-950"
          >
            <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{message}</span>
          </div>

          <div>
            <label
              htmlFor="reg-code"
              className="mb-1.5 block font-ui text-xs font-medium leading-4 text-elara-charcoal/80"
            >
              Verification code
            </label>
            <div className="relative">
              <KeyIcon
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-elara-muted"
                aria-hidden="true"
              />
              <input
                id="reg-code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                spellCheck={false}
                placeholder="Enter verification code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setErrors((prev) => ({ ...prev, code: undefined }));
                }}
                aria-invalid={Boolean(errors.code)}
                aria-describedby={errors.code ? 'reg-code-error' : undefined}
                className={`${inputBaseClass} pl-10 font-medium tracking-[0.16em]`}
                required
              />
            </div>
            {errors.code && (
              <p id="reg-code-error" className="mt-1 text-xs text-red-700">{errors.code}</p>
            )}
          </div>

          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
            {submitting && (
              <SpinnerGapIcon
                className="h-4 w-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}
            {submitting ? 'Verifying…' : 'Verify registration'}
          </Button>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              className="font-medium text-elara-muted underline underline-offset-4 hover:text-elara-dark"
              onClick={() => {
                setAwaitingCode(false);
                setCode('');
                setServerError('');
              }}
            >
              Edit details
            </button>
            <button
              type="button"
              className="font-medium text-elara-forest underline underline-offset-4 hover:text-elara-dark disabled:cursor-not-allowed disabled:opacity-60"
              onClick={handleResend}
              disabled={resendCountdown > 0 || submitting}
            >
              {resendCountdown > 0 ? `Resend code in ${resendCountdown}s` : 'Resend code'}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          <div role="radiogroup" aria-labelledby="reg-channel-label">
            <span
              id="reg-channel-label"
              className="mb-1.5 block font-ui text-xs font-medium leading-4 text-elara-charcoal/80"
            >
              Verify account via
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-xl border elara-hairline bg-elara-cream/70 p-1">
              {[
                ['email', 'Email', EnvelopeIcon],
                ['sms', 'Mobile', DeviceMobileIcon],
              ].map(([channel, label, ChannelIcon]) => {
                const selected = primaryChannel === channel;
                return (
                  <button
                    key={channel}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setPrimaryChannel(channel);
                      setErrors((prev) => ({
                        ...prev,
                        email: undefined,
                        phoneNumber: undefined,
                      }));
                    }}
                    className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-200 ${
                      selected
                        ? 'bg-white text-elara-dark shadow-sm'
                        : 'text-elara-muted hover:text-elara-dark'
                    }`}
                  >
                    <ChannelIcon
                      className={`h-4 w-4 ${selected ? 'text-elara-forest' : 'text-elara-muted'}`}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-first"
                className="mb-1.5 block font-ui text-xs font-medium leading-4 text-elara-charcoal/80"
              >
                First Name
              </label>
              <div className="relative">
                <UserIcon
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-elara-muted"
                  aria-hidden="true"
                />
                <input
                  id="reg-first"
                  name="given-name"
                  type="text"
                  autoComplete="given-name"
                  placeholder="Ananya"
                  value={form.firstName}
                  onChange={updateField('firstName')}
                  aria-invalid={Boolean(errors.firstName)}
                  aria-describedby={errors.firstName ? 'reg-first-error' : undefined}
                  className={`${inputBaseClass} pl-10`}
                  required
                />
              </div>
              {errors.firstName && (
                <p id="reg-first-error" className="mt-1 text-xs text-red-700">{errors.firstName}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-last"
                className="mb-1.5 block font-ui text-xs font-medium leading-4 text-elara-charcoal/80"
              >
                Last Name
              </label>
              <input
                id="reg-last"
                name="family-name"
                type="text"
                autoComplete="family-name"
                placeholder="Sen"
                value={form.lastName}
                onChange={updateField('lastName')}
                aria-invalid={Boolean(errors.lastName)}
                aria-describedby={errors.lastName ? 'reg-last-error' : undefined}
                className={`${inputBaseClass} pl-3.5`}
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
              className="mb-1.5 block font-ui text-xs font-medium leading-4 text-elara-charcoal/80"
            >
              Email Address {primaryChannel === 'email' ? '' : '(optional)'}
            </label>
            <div className="relative">
              <EnvelopeIcon
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-elara-muted"
                aria-hidden="true"
              />
              <input
                id="reg-email"
                name="email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                placeholder="ananya@example.com"
                value={form.email}
                onChange={updateField('email')}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'reg-email-error' : undefined}
                className={`${inputBaseClass} pl-10`}
                required={primaryChannel === 'email'}
              />
            </div>
            {errors.email && (
              <p id="reg-email-error" className="mt-1 text-xs text-red-700">{errors.email}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-phone"
              className="mb-1.5 block font-ui text-xs font-medium leading-4 text-elara-charcoal/80"
            >
              Mobile number {primaryChannel === 'sms' ? '' : '(optional)'}
            </label>
            <div className="relative">
              <DeviceMobileIcon
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-elara-muted"
                aria-hidden="true"
              />
              <input
                id="reg-phone"
                name="tel"
                type="tel"
                autoComplete="tel"
                value={form.phoneNumber}
                onChange={updateField('phoneNumber')}
                placeholder="+91 98765 43210"
                aria-invalid={Boolean(errors.phoneNumber)}
                aria-describedby={errors.phoneNumber ? 'reg-phone-error' : undefined}
                className={`${inputBaseClass} pl-10`}
                required={primaryChannel === 'sms'}
              />
            </div>
            {errors.phoneNumber && (
              <p id="reg-phone-error" className="mt-1 text-xs text-red-700">{errors.phoneNumber}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-password"
                  className="mb-1.5 block font-ui text-xs font-medium leading-4 text-elara-charcoal/80"
                >
                  Password
                </label>
                <div className="relative">
                  <LockSimpleIcon
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-elara-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-password"
                    name="new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={updateField('password')}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={getDescribedBy('reg-password-help', errors.password && 'reg-password-error')}
                    className={`${inputBaseClass} pl-10 pr-10`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((previous) => !previous)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-elara-muted transition-colors hover:bg-elara-ivory hover:text-elara-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
                  >
                    {showPassword ? <EyeSlashIcon className="h-4 w-4" aria-hidden="true" /> : <EyeIcon className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
                {errors.password && (
                  <p id="reg-password-error" className="mt-1 text-xs text-red-700">{errors.password}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-confirm"
                  className="mb-1.5 block font-ui text-xs font-medium leading-4 text-elara-charcoal/80"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <LockSimpleIcon
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-elara-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-confirm"
                    name="confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={form.confirmPassword}
                    onChange={updateField('confirmPassword')}
                    aria-invalid={Boolean(errors.confirmPassword)}
                    aria-describedby={errors.confirmPassword ? 'reg-confirm-error' : undefined}
                    className={`${inputBaseClass} pl-10 pr-10`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((previous) => !previous)}
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showConfirmPassword}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-elara-muted transition-colors hover:bg-elara-ivory hover:text-elara-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
                  >
                    {showConfirmPassword ? <EyeSlashIcon className="h-4 w-4" aria-hidden="true" /> : <EyeIcon className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <p id="reg-confirm-error" className="mt-1 text-xs text-red-700">{errors.confirmPassword}</p>
                )}
              </div>
            </div>
            <p id="reg-password-help" className="text-xs text-elara-muted">
              Use at least three character types (uppercase, lowercase, numbers, or symbols).
            </p>
          </div>

          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
            {submitting && (
              <SpinnerGapIcon
                className="h-4 w-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}
            {submitting ? 'Creating account…' : 'Create Guest Account'}
          </Button>
        </form>
      )}

      {serverError && (
        <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
          {serverError}
        </p>
      )}

      <p className="mt-5 border-t elara-hairline pt-4 text-center text-sm text-elara-muted">
        Already have an account?{' '}
        <Link to={ROUTES.LOGIN} className="font-medium text-elara-forest hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

export default RegisterPage;
