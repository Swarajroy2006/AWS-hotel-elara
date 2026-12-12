import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircleIcon,
  DeviceMobileIcon,
  EnvelopeIcon,
  EyeIcon,
  EyeSlashIcon,
  KeyIcon,
  LockSimpleIcon,
  ShieldCheckIcon,
  SpinnerGapIcon,
  UserIcon,
} from '@phosphor-icons/react';
import { ROUTES } from '../../constants/routes.js';
import Button from '../../components/common/Button.jsx';
import LoadingScreen from '../../components/common/LoadingScreen.jsx';
import OtpCodeInput from '../../components/common/OtpCodeInput.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { focusFirstInvalidField } from '../../utils/formAccessibility.js';
import {
  resendRegistrationOtp,
  sendLoginOtp,
  verifyLoginOtp,
  verifyRegistrationContact,
} from '../../services/api/authService.js';

function getLoginDestination({ adminMode, isAdmin, requestedPath }) {
  if (isAdmin) return ROUTES.ADMIN_DASHBOARD;
  if (adminMode) return ROUTES.GUEST_ACCOUNT;

  const requestedPathname = requestedPath?.split(/[?#]/, 1)[0];
  const isSafeGuestPath =
    requestedPath?.startsWith('/') &&
    !requestedPath.startsWith('//') &&
    requestedPathname !== ROUTES.ADMIN_DASHBOARD &&
    !requestedPathname?.startsWith(`${ROUTES.ADMIN_DASHBOARD}/`);

  return isSafeGuestPath ? requestedPath : ROUTES.GUEST_ACCOUNT;
}

/**
 * Guest and administrator sign-in page backed by the Hotel Elara API.
 */
function LoginPage({ adminMode = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const routeNotice = location.state?.message || '';
  const { user, loading, isAdmin, signIn, refreshUser } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loginMethod, setLoginMethod] = useState('otp');
  const [otpChannel, setOtpChannel] = useState('email');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpMessage, setOtpMessage] = useState('');
  const [resendCountdown, setResendCountdown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [accountNotFound, setAccountNotFound] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [verificationChannel, setVerificationChannel] = useState('email');
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationMessage, setVerificationMessage] = useState('');
  const [verificationError, setVerificationError] = useState('');
  const [verificationSubmitting, setVerificationSubmitting] = useState(false);

  useEffect(() => {
    if (resendCountdown <= 0) return undefined;
    const timer = setTimeout(() => setResendCountdown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  if (loading) {
    return (
      <LoadingScreen
        title="Verifying your account…"
        subtitle="Checking your Hotel Elara session"
        compact
      />
    );
  }
  if (user) {
    return (
      <Navigate
        to={getLoginDestination({
          adminMode,
          isAdmin,
          requestedPath: searchParams.get('next'),
        })}
        replace
      />
    );
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!identifier.trim()) next.identifier = 'Enter your email address or mobile number.';
    if (adminMode && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim())) {
      next.identifier = 'Enter a valid email address.';
    }
    if (!password) next.password = 'Enter your password.';
    setErrors(next);
    setServerError('');
    setAccountNotFound(false);
    if (Object.keys(next).length > 0) {
      focusFirstInvalidField(
        {
          'login-identifier': next.identifier,
          'login-password': next.password,
        },
        ['login-identifier', 'login-password']
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await signIn(
        adminMode
          ? { email: identifier.trim(), password }
          : { identifier: identifier.trim(), password },
        { admin: adminMode }
      );
      const destination = getLoginDestination({
        adminMode,
        isAdmin: Boolean(result?.isAdmin),
        requestedPath: searchParams.get('next'),
      });
      navigate(destination, { replace: true });
    } catch (error) {
      setAccountNotFound(error.response?.data?.error?.code === 'ACCOUNT_NOT_FOUND');
      const needsVerification = !adminMode && error.response?.data?.error?.code === 'ACCOUNT_UNVERIFIED';
      setVerificationRequired(needsVerification);
      if (needsVerification) {
        setVerificationChannel(identifier.includes('@') ? 'email' : 'sms');
      }
      setServerError(
        error.response?.data?.error?.message ||
          'Sign-in failed. Check your details and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerification = async (event) => {
    event.preventDefault();
    setVerificationSubmitting(true);
    setVerificationError('');
    setVerificationMessage('');
    try {
      await verifyRegistrationContact({
        channel: verificationChannel,
        contact: identifier.trim(),
        code: verificationCode.trim(),
      });
      setVerificationMessage('Verification completed. Sign in again to continue.');
      setVerificationRequired(false);
      setOtpSent(false);
      setOtpCode('');
      setOtpMessage('');
      setResendCountdown(0);
      setServerError('');
    } catch (error) {
      setVerificationError(
        error.response?.data?.error?.message || 'The verification code could not be confirmed.'
      );
    } finally {
      setVerificationSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setVerificationSubmitting(true);
    setVerificationError('');
    setVerificationMessage('');
    try {
      const result = await resendRegistrationOtp({
        channel: verificationChannel,
        contact: identifier.trim(),
      });
      setVerificationMessage(result.message);
    } catch (error) {
      setVerificationError(
        error.response?.data?.error?.message || 'A verification code could not be requested.'
      );
    } finally {
      setVerificationSubmitting(false);
    }
  };

  const openRegistrationVerification = () => {
    setVerificationChannel(otpChannel);
    setVerificationCode('');
    setVerificationMessage('');
    setVerificationError('');
    setVerificationRequired(true);
  };

  const requestLoginOtp = async () => {
    setServerError('');
    setAccountNotFound(false);
    setOtpMessage('');
    setSubmitting(true);
    try {
      const result = await sendLoginOtp({
        channel: otpChannel,
        contact: identifier.trim(),
      });
      setOtpSent(true);
      setOtpMessage(result.message);
      setResendCountdown(result.resendAfterSeconds || 0);
    } catch (error) {
      setAccountNotFound(error.response?.data?.error?.code === 'ACCOUNT_NOT_FOUND');
      setServerError(
        error.response?.data?.error?.message || 'A verification code could not be requested.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async (event) => {
    event.preventDefault();
    const next = {};
    if (!identifier.trim()) {
      next.identifier = otpChannel === 'sms'
        ? 'Enter your mobile number.'
        : 'Enter your email address.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstInvalidField({ 'login-identifier': next.identifier }, ['login-identifier']);
      return;
    }
    await requestLoginOtp();
  };

  const handleResendLoginOtp = async () => {
    await requestLoginOtp();
  };

  const handleOtpSignIn = async (event) => {
    event.preventDefault();
    const next = {};
    if (!otpCode.trim()) next.otpCode = 'Enter the verification code.';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstInvalidField({ 'login-otp-code': next.otpCode }, ['login-otp-code']);
      return;
    }
    setServerError('');
    setSubmitting(true);
    try {
      const result = await verifyLoginOtp({
        channel: otpChannel,
        contact: identifier.trim(),
        code: otpCode.trim(),
      });
      await refreshUser();
      navigate(getLoginDestination({
        adminMode,
        isAdmin: Boolean(result.isAdmin),
        requestedPath: searchParams.get('next'),
      }), { replace: true });
    } catch (error) {
      setServerError(
        error.response?.data?.error?.message || 'The verification code could not be confirmed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const IdentifierIcon =
    loginMethod === 'otp' && !adminMode
      ? otpChannel === 'sms'
        ? DeviceMobileIcon
        : EnvelopeIcon
      : adminMode
        ? EnvelopeIcon
        : UserIcon;

  return (
    <div>
      <header className="mb-6">
        <p className="elara-eyebrow">{adminMode ? 'Hotel Operations' : 'Welcome Back'}</p>
        <h2 className="mt-1.5 font-display text-3xl text-elara-dark sm:text-4xl">
          {adminMode ? 'Admin Login' : 'Guest Login'}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-elara-muted">
          {adminMode
            ? 'Sign in with an authorized Hotel Elara administrator account.'
            : 'Access your upcoming stays, dining notes, and personal sanctuary preferences.'}
        </p>
      </header>

      {!adminMode && (
        <div
          className="mb-6 grid grid-cols-2 gap-1 rounded-xl border elara-hairline bg-elara-cream/70 p-1"
          role="tablist"
          aria-label="Sign-in method"
        >
          {[
            ['password', 'Password', KeyIcon],
            ['otp', 'Login with OTP', ShieldCheckIcon],
          ].map(([method, label, TabIcon]) => {
            const active = loginMethod === method;
            return (
              <button
                key={method}
                id={`login-tab-${method}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="login-method-panel"
                tabIndex={active ? 0 : -1}
                onClick={() => {
                  setLoginMethod(method);
                  setOtpSent(false);
                  setOtpCode('');
                  setResendCountdown(0);
                  setErrors({});
                  setServerError('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                    event.preventDefault();
                    const nextMethod = loginMethod === 'password' ? 'otp' : 'password';
                    setLoginMethod(nextMethod);
                    setOtpSent(false);
                    setOtpCode('');
                    setResendCountdown(0);
                    setErrors({});
                    setServerError('');
                    document.getElementById(`login-tab-${nextMethod}`)?.focus();
                  }
                }}
                className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200 ${
                  active
                    ? 'bg-white text-elara-dark shadow-sm'
                    : 'text-elara-muted hover:text-elara-dark'
                }`}
              >
                <TabIcon
                  className={`h-4 w-4 ${active ? 'text-elara-forest' : 'text-elara-muted'}`}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}

      <form
        id="login-method-panel"
        role={!adminMode ? 'tabpanel' : undefined}
        aria-labelledby={!adminMode ? `login-tab-${loginMethod}` : undefined}
        onSubmit={loginMethod === 'password' || adminMode
          ? handleSubmit
          : otpSent ? handleOtpSignIn : handleSendOtp}
        noValidate
        className="space-y-4"
      >
        <div>
          <label
            htmlFor="login-identifier"
            className="mb-1.5 block font-ui text-xs font-medium leading-4 text-elara-charcoal/80"
          >
            {adminMode ? 'Email address' : 'Email or mobile number'}
          </label>
          <div className="relative">
            <IdentifierIcon
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-elara-muted"
              aria-hidden="true"
            />
            <input
              id="login-identifier"
              name="username"
              type={adminMode ? 'email' : loginMethod === 'otp' && otpChannel === 'sms' ? 'tel' : 'text'}
              autoComplete={loginMethod === 'otp' && otpChannel === 'sms' ? 'tel' : 'username'}
              spellCheck={false}
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                setErrors((prev) => ({ ...prev, identifier: undefined }));
                setAccountNotFound(false);
                setServerError('');
              }}
              placeholder={
                adminMode
                  ? 'admin@example.com'
                  : loginMethod === 'otp'
                    ? otpChannel === 'sms'
                      ? '+91 98765 43210'
                      : 'ananya@example.com'
                    : 'Email or +91 mobile number'
              }
              aria-invalid={Boolean(errors.identifier)}
              aria-describedby={errors.identifier ? 'login-identifier-error' : undefined}
              disabled={loginMethod === 'otp' && otpSent}
              className="h-[42px] w-full rounded-lg border border-elara-forest/20 bg-white pl-10 pr-3.5 text-sm text-elara-dark transition-colors focus:border-elara-forest focus:outline-none focus:ring-2 focus:ring-elara-forest/10 disabled:bg-elara-ivory/60 disabled:text-elara-muted"
              required
            />
          </div>
          {errors.identifier && (
            <p id="login-identifier-error" className="mt-1.5 text-xs text-red-700">
              {errors.identifier}
            </p>
          )}
        </div>

        {loginMethod === 'otp' && !adminMode && (
          <div role="group" aria-labelledby="login-otp-channel-label">
            <span
              id="login-otp-channel-label"
              className="mb-1.5 block font-ui text-xs font-medium leading-4 text-elara-charcoal/80"
            >
              Send code to
            </span>
            <div className="grid grid-cols-2 gap-2">
              {[
                ['email', 'Email', EnvelopeIcon],
                ['sms', 'Mobile', DeviceMobileIcon],
              ].map(([channelValue, channelLabel, ChannelIcon]) => {
                const selected = otpChannel === channelValue;
                return (
                  <button
                    key={channelValue}
                    type="button"
                    aria-pressed={selected}
                    disabled={otpSent}
                    onClick={() => {
                      setOtpChannel(channelValue);
                      setOtpSent(false);
                      setOtpCode('');
                      setResendCountdown(0);
                      setAccountNotFound(false);
                      setServerError('');
                      setErrors((prev) => ({ ...prev, identifier: undefined }));
                    }}
                    className={`inline-flex h-[42px] items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
                      selected
                        ? 'border-elara-forest bg-elara-forest/5 text-elara-dark'
                        : 'border-elara-forest/15 bg-elara-ivory/40 text-elara-muted hover:border-elara-forest/35 hover:text-elara-dark'
                    }`}
                  >
                    <ChannelIcon
                      className={`h-4 w-4 ${selected ? 'text-elara-forest' : 'text-elara-muted'}`}
                      aria-hidden="true"
                    />
                    <span>{channelLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {(loginMethod === 'password' || adminMode) && (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block font-ui text-xs font-medium leading-4 text-elara-charcoal/80"
              >
                Password
              </label>
              <Link
                to={ROUTES.FORGOT_PASSWORD}
                className="font-ui text-xs font-medium leading-4 text-elara-forest hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <LockSimpleIcon
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-elara-muted"
                aria-hidden="true"
              />
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrors((prev) => ({ ...prev, password: undefined }));
                }}
                placeholder="••••••••"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'login-password-error' : undefined}
                className="h-[42px] w-full rounded-lg border border-elara-forest/20 bg-white pl-10 pr-11 text-sm text-elara-dark transition-colors focus:border-elara-forest focus:outline-none focus:ring-2 focus:ring-elara-forest/10"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-elara-muted transition-colors hover:bg-elara-ivory hover:text-elara-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
              >
                {showPassword ? <EyeSlashIcon className="h-4 w-4" aria-hidden="true" /> : <EyeIcon className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
            {errors.password && (
              <p id="login-password-error" className="mt-1.5 text-xs text-red-700">
                {errors.password}
              </p>
            )}
          </div>
        )}

        {loginMethod === 'otp' && !adminMode && otpSent && (
          <div className="space-y-4 rounded-xl border elara-hairline bg-elara-ivory/45 p-4">
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950"
            >
              <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{otpMessage}</span>
            </div>
            <div>
              <label htmlFor="login-otp-code" className="mb-2 block font-ui text-xs font-medium text-elara-charcoal/80">
                Verification code
              </label>
              <OtpCodeInput
                id="login-otp-code"
                name="one-time-code"
                label="Verification code"
                value={otpCode}
                onChange={(nextCode) => {
                  setOtpCode(nextCode);
                  setErrors((prev) => ({ ...prev, otpCode: undefined }));
                }}
                disabled={submitting}
                required
                autoFocus
                invalid={Boolean(errors.otpCode)}
                describedBy={errors.otpCode ? 'login-otp-code-error' : undefined}
              />
              {errors.otpCode && (
                <p id="login-otp-code-error" className="mt-1.5 text-xs text-red-700">
                  {errors.otpCode}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                className="font-medium text-elara-forest underline underline-offset-4 hover:text-elara-dark"
                onClick={() => {
                  setOtpSent(false);
                  setOtpCode('');
                  setResendCountdown(0);
                }}
              >
                Change contact
              </button>
              <button
                type="button"
                className="font-medium text-elara-forest underline underline-offset-4 hover:text-elara-dark disabled:cursor-not-allowed disabled:opacity-60"
                onClick={handleResendLoginOtp}
                disabled={resendCountdown > 0 || submitting}
              >
                {resendCountdown > 0 ? `Resend code in ${resendCountdown}s` : 'Resend code'}
              </button>
            </div>
          </div>
        )}

        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
          {submitting && (
            <SpinnerGapIcon
              className="h-4 w-4 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          )}
          {submitting
            ? loginMethod === 'otp' && !adminMode && !otpSent ? 'Requesting code…' : 'Signing in…'
            : adminMode
              ? 'Sign in as admin'
              : loginMethod === 'otp'
                ? otpSent ? 'Verify and sign in' : 'Send sign-in code'
                : 'Sign in as guest'}
        </Button>
      </form>

      {!adminMode && !verificationRequired && (
        <div className="mt-4 flex min-h-6 items-center justify-center">
          {loginMethod === 'otp' && (
            <button
              type="button"
              className="text-xs font-medium text-elara-forest underline underline-offset-4 transition-colors hover:text-elara-dark"
              onClick={openRegistrationVerification}
            >
              Need to verify your account?
            </button>
          )}
        </div>
      )}

      {serverError && (
        <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
          {serverError}
        </p>
      )}
      {accountNotFound && !adminMode && (
        <p className="mt-3 text-center text-sm text-elara-muted">
          <Link to={ROUTES.REGISTER} className="font-medium text-elara-forest underline hover:text-elara-dark">
            Create account
          </Link>
        </p>
      )}

      {verificationRequired && (
        <form onSubmit={handleVerification} className="mt-5 space-y-3.5 rounded-xl border elara-hairline bg-elara-ivory/45 p-5">
          <p className="text-sm text-elara-muted">
            If your registration is not verified yet, request a verification code and enter it here.
          </p>
          <label htmlFor="login-verification-channel" className="block font-ui text-xs font-medium text-elara-charcoal/80">
            Verification method
          </label>
          <select
            id="login-verification-channel"
            value={verificationChannel}
            onChange={(event) => setVerificationChannel(event.target.value)}
            className="w-full rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest focus:outline-none"
          >
            <option value="email">Email</option>
            <option value="sms">Mobile</option>
          </select>
          <label htmlFor="login-verification-code" className="block font-ui text-xs font-medium text-elara-charcoal/80">
            Verification code
          </label>
          <OtpCodeInput
            id="login-verification-code"
            name="verification-code"
            label="Verification code"
            value={verificationCode}
            onChange={setVerificationCode}
            disabled={verificationSubmitting}
            required
          />
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={verificationSubmitting}>
            {verificationSubmitting && (
              <SpinnerGapIcon
                className="h-4 w-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}
            {verificationSubmitting ? 'Verifying…' : 'Verify account'}
          </Button>
          <button
            type="button"
            className="text-xs font-medium text-elara-forest underline underline-offset-4 hover:text-elara-dark"
            onClick={handleResendVerification}
            disabled={verificationSubmitting}
          >
            Resend code
          </button>
          {verificationMessage && <p role="status" className="text-sm text-elara-muted">{verificationMessage}</p>}
          {verificationError && <p role="alert" className="text-sm text-red-700">{verificationError}</p>}
        </form>
      )}

      {!serverError && !verificationMessage && routeNotice && (
        <p role="status" className="mt-4 rounded-xl border border-green-200 bg-green-50 p-3.5 text-sm text-green-900">
          {routeNotice}
        </p>
      )}

      {verificationMessage && !verificationRequired && (
        <p role="status" className="mt-4 rounded-xl border border-green-200 bg-green-50 p-3.5 text-sm text-green-900">
          {verificationMessage}
        </p>
      )}

      <p className="mt-6 border-t elara-hairline pt-5 text-center text-sm text-elara-muted">
        {adminMode ? (
          <>
            Looking for guest access?{' '}
            <Link to={ROUTES.LOGIN} className="font-medium text-elara-forest hover:underline">
              Guest sign in
            </Link>
          </>
        ) : (
          <>
            New to Hotel Elara?{' '}
            <Link to={ROUTES.REGISTER} className="font-medium text-elara-forest hover:underline">
              Create an account
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

export default LoginPage;

