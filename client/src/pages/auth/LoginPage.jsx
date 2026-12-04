import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { ROUTES } from '../../constants/routes.js';
import Button from '../../components/common/Button.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  confirmGuestRegistration,
  resendEmailOtp,
  resendMobileOtp,
  verifyGuestPhone,
} from '../../services/api/authService.js';

/**
 * Guest and administrator sign-in page backed by the Hotel Elara API.
 */
function LoginPage({ adminMode = false }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [verificationChannel, setVerificationChannel] = useState('email');
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationMessage, setVerificationMessage] = useState('');
  const [verificationError, setVerificationError] = useState('');
  const [verificationSubmitting, setVerificationSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (password.length < 12) {
      next.password = 'Password must be at least 12 characters.';
    }
    setErrors(next);
    setServerError('');
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      await signIn({ email: email.trim(), password }, { admin: adminMode });
      const requestedPath = searchParams.get('next');
      const requestedPathname = requestedPath?.split(/[?#]/, 1)[0];
      const isSafeGuestPath =
        requestedPath?.startsWith('/') &&
        !requestedPath.startsWith('//') &&
        requestedPathname !== ROUTES.ADMIN_DASHBOARD &&
        !requestedPathname?.startsWith(`${ROUTES.ADMIN_DASHBOARD}/`);
      const destination = adminMode
        ? ROUTES.ADMIN_DASHBOARD
        : isSafeGuestPath
          ? requestedPath
          : ROUTES.GUEST_ACCOUNT;
      navigate(destination, { replace: true });
    } catch (error) {
      setVerificationRequired(!adminMode && error.response?.data?.error?.code === 'ACCOUNT_UNVERIFIED');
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
      if (verificationChannel === 'email') {
        await confirmGuestRegistration({ email: email.trim(), code: verificationCode.trim() });
      } else {
        await verifyGuestPhone({ email: email.trim(), code: verificationCode.trim() });
      }
      setVerificationMessage('Verification completed. Sign in again to continue.');
      setVerificationRequired(false);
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
      const resend = verificationChannel === 'email' ? resendEmailOtp : resendMobileOtp;
      const result = await resend(email.trim());
      setVerificationMessage(result.message);
    } catch (error) {
      setVerificationError(
        error.response?.data?.error?.message || 'A verification code could not be requested.'
      );
    } finally {
      setVerificationSubmitting(false);
    }
  };

  return (
    <div>
      <header className="mb-8">
        <p className="elara-eyebrow">{adminMode ? 'Hotel Operations' : 'Welcome Back'}</p>
        <h2 className="mt-2 font-display text-3xl text-elara-dark sm:text-4xl">
          {adminMode ? 'Admin Login' : 'Guest Login'}
        </h2>
        <p className="mt-2 text-sm text-elara-muted">
          {adminMode
            ? 'Sign in with an authorized Hotel Elara administrator account.'
            : 'Access your upcoming stays, dining notes, and personal sanctuary preferences.'}
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted"
          >
            Email Address
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="guest@example.com"
            aria-invalid={Boolean(errors.email)}
            className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
            required
          />
          {errors.email && <p className="mt-1 text-xs text-red-700">{errors.email}</p>}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="login-password"
              className="block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted"
            >
              Password
            </label>
            <Link
              to={ROUTES.FORGOT_PASSWORD}
              className="font-ui text-xs text-elara-forest hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              aria-invalid={Boolean(errors.password)}
              className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 pr-11 text-sm text-elara-dark"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-elara-muted hover:text-elara-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="mt-1 text-xs text-red-700">{errors.password}</p>}
        </div>

        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
          {submitting ? 'Signing in…' : adminMode ? 'Sign in as admin' : 'Sign in as guest'}
        </Button>
      </form>

      {serverError && (
        <p role="alert" className="mt-4 rounded-sm border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {serverError}
        </p>
      )}

      {verificationRequired && (
        <form onSubmit={handleVerification} className="mt-5 space-y-3 rounded-sm border border-elara-forest/20 p-4">
          <p className="text-sm text-elara-muted">
            Verify your account with the code sent to your email or mobile number.
          </p>
          <label htmlFor="login-verification-channel" className="block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted">
            Verification method
          </label>
          <select
            id="login-verification-channel"
            value={verificationChannel}
            onChange={(event) => setVerificationChannel(event.target.value)}
            className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
          >
            <option value="email">Email</option>
            <option value="phone">Mobile</option>
          </select>
          <label htmlFor="login-verification-code" className="block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted">
            Verification code
          </label>
          <input
            id="login-verification-code"
            name="verification-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={verificationCode}
            onChange={(event) => setVerificationCode(event.target.value)}
            className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
            required
          />
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={verificationSubmitting}>
            {verificationSubmitting ? 'Verifying…' : 'Verify account'}
          </Button>
          <button type="button" className="text-sm text-elara-forest underline" onClick={handleResendVerification} disabled={verificationSubmitting}>
            Resend code
          </button>
          {verificationMessage && <p role="status" className="text-sm text-elara-muted">{verificationMessage}</p>}
          {verificationError && <p role="alert" className="text-sm text-red-700">{verificationError}</p>}
        </form>
      )}

      {verificationMessage && !verificationRequired && (
        <p role="status" className="mt-4 rounded-sm border border-green-300 bg-green-50 p-3 text-sm text-green-900">
          {verificationMessage}
        </p>
      )}

      <p className="mt-8 border-t elara-hairline pt-6 text-center text-sm text-elara-muted">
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

