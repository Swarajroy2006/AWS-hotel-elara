import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EyeIcon, EyeSlashIcon } from '@phosphor-icons/react';
import { ROUTES } from '../../constants/routes.js';
import Button from '../../components/common/Button.jsx';
import { requestPasswordReset, resetPassword } from '../../services/api/authService.js';
import { focusFirstInvalidField } from '../../utils/formAccessibility.js';

function ForgotPasswordPage() {
  const [channel, setChannel] = useState('email');
  const [contact, setContact] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (resendCountdown <= 0) return undefined;
    const timer = setTimeout(() => setResendCountdown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!codeSent) {
      if (!contact.trim()) {
        next['recovery-contact'] = channel === 'email'
          ? 'Enter your email address.'
          : 'Enter your mobile number.';
      }
    } else {
      if (!code.trim()) next['reset-code'] = 'Enter the verification code.';
      if (!newPassword || newPassword.length < 12) {
        next['new-password'] = 'Enter a new password (at least 12 characters).';
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstInvalidField(next, ['recovery-contact', 'reset-code', 'new-password']);
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      if (!codeSent) {
        const result = await requestPasswordReset({ channel, contact: contact.trim() });
        setMessage(result.message);
        setCodeSent(true);
        setResendCountdown(result.resendAfterSeconds || 0);
      } else {
        await resetPassword({
          channel,
          contact: contact.trim(),
          code: code.trim(),
          newPassword,
        });
        setMessage('Password updated. Return to sign in with your new password.');
      }
    } catch (requestError) {
      setError(
        requestError.response?.data?.error?.message ||
          'Password recovery could not be completed. Check the code and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setSubmitting(true);
    try {
      const result = await requestPasswordReset({ channel, contact: contact.trim() });
      setMessage(result.message);
      setResendCountdown(result.resendAfterSeconds || 0);
    } catch (requestError) {
      setError(
        requestError.response?.data?.error?.message ||
          'A recovery code could not be requested.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <header className="mb-8">
        <p className="elara-eyebrow">Account Recovery</p>
        <h2 className="mt-2 font-display text-3xl text-elara-dark sm:text-4xl">Reset Password</h2>
        <p className="mt-2 text-sm text-elara-muted">
          Request a verification code, then choose a new password for your account.
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div>
          <label htmlFor="recovery-channel" className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80">
            Recovery contact
          </label>
          <select
            id="recovery-channel"
            value={channel}
            onChange={(event) => setChannel(event.target.value)}
            disabled={codeSent}
            className="mb-2 w-full rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
          >
            <option value="email">Email</option>
            <option value="sms">Mobile</option>
          </select>
          <input
            id="recovery-contact"
            name="username"
            type={channel === 'email' ? 'email' : 'tel'}
            autoComplete={channel === 'email' ? 'email' : 'tel'}
            spellCheck={false}
            value={contact}
            onChange={(event) => {
              setContact(event.target.value);
              setErrors((prev) => ({ ...prev, 'recovery-contact': undefined }));
            }}
            placeholder={channel === 'email' ? 'guest@example.com' : '+91 98765 43210'}
            aria-invalid={Boolean(errors['recovery-contact'])}
            aria-describedby={errors['recovery-contact'] ? 'recovery-contact-error' : undefined}
            className="w-full rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
            required
            disabled={codeSent}
          />
          {errors['recovery-contact'] && (
            <p id="recovery-contact-error" className="mt-1 text-xs text-red-700">
              {errors['recovery-contact']}
            </p>
          )}
        </div>

        {codeSent && (
          <>
            <p role="status" aria-live="polite" className="text-sm text-elara-muted">{message}</p>
            <button
              type="button"
              onClick={handleResend}
              disabled={resendCountdown > 0 || submitting}
              className="text-sm text-elara-forest underline disabled:cursor-not-allowed disabled:opacity-60"
            >
              {resendCountdown > 0 ? `Resend code in ${resendCountdown}s` : 'Resend recovery code'}
            </button>
            <div>
              <label htmlFor="reset-code" className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80">
                Verification code
              </label>
              <input
                id="reset-code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                spellCheck={false}
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setErrors((prev) => ({ ...prev, 'reset-code': undefined }));
                }}
                aria-invalid={Boolean(errors['reset-code'])}
                aria-describedby={errors['reset-code'] ? 'reset-code-error' : undefined}
                className="w-full rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
                required
              />
              {errors['reset-code'] && (
                <p id="reset-code-error" className="mt-1 text-xs text-red-700">
                  {errors['reset-code']}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="new-password" className="mb-1.5 block font-ui text-xs font-medium text-elara-charcoal/80">
                New password
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  name="new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={12}
                  value={newPassword}
                  onChange={(event) => {
                    setNewPassword(event.target.value);
                    setErrors((prev) => ({ ...prev, 'new-password': undefined }));
                  }}
                  aria-invalid={Boolean(errors['new-password'])}
                  aria-describedby={errors['new-password'] ? 'new-password-error' : undefined}
                  className="w-full rounded-lg border border-elara-forest/20 bg-white px-3.5 py-2.5 pr-11 text-sm text-elara-dark focus:border-elara-forest/60 focus:outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((previous) => !previous)}
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showNewPassword}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-elara-muted hover:text-elara-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
                >
                  {showNewPassword ? <EyeSlashIcon className="h-4 w-4" aria-hidden="true" /> : <EyeIcon className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
              {errors['new-password'] && (
                <p id="new-password-error" className="mt-1 text-xs text-red-700">
                  {errors['new-password']}
                </p>
              )}
            </div>
          </>
        )}

        {!message.startsWith('Password updated') && (
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
            {submitting ? 'Working…' : codeSent ? 'Set new password' : 'Request recovery code'}
          </Button>
        )}
      </form>

      {message.startsWith('Password updated') && (
        <p role="status" className="mt-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-900">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      <p className="mt-8 border-t elara-hairline pt-6 text-center text-sm text-elara-muted">
        Remembered your password?{' '}
        <Link to={ROUTES.LOGIN} className="font-medium text-elara-forest hover:underline">
          Return to sign in
        </Link>
      </p>
    </div>
  );
}

export default ForgotPasswordPage;
