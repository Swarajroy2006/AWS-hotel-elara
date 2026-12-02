import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../constants/routes.js';
import Button from '../../components/common/Button.jsx';
import StatusBanner from '../../components/common/StatusBanner.jsx';

/**
 * Password Reset Request UI (/forgot-password).
 * Visual layout prepared for Amazon Cognito recovery flow in Phase 2.
 */
function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [phaseNotice, setPhaseNotice] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter the email address associated with your account.');
      return;
    }
    setError('');
    setPhaseNotice(true);
  };

  return (
    <div>
      <header className="mb-8">
        <p className="elara-eyebrow">Account Recovery</p>
        <h2 className="mt-2 font-display text-3xl text-elara-dark sm:text-4xl">
          Reset Password
        </h2>
        <p className="mt-2 text-sm text-elara-muted">
          Enter your email address and we will prepare a verification code once Cognito recovery is enabled.
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div>
          <label
            htmlFor="forgot-email"
            className="mb-1.5 block font-ui text-xs uppercase tracking-[0.14em] text-elara-muted"
          >
            Email Address
          </label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="guest@example.com"
            aria-invalid={Boolean(error)}
            className="w-full rounded-sm border border-elara-forest/20 bg-white px-3.5 py-2.5 text-sm text-elara-dark"
            required
          />
          {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
        </div>

        <Button type="submit" variant="primary" size="lg" className="w-full">
          Request Recovery Code
        </Button>
      </form>

      {phaseNotice && (
        <StatusBanner title="Phase 2 Recovery Pending" className="mt-5">
          Email format verified. Cognito password reset verification will connect in Phase 2.
        </StatusBanner>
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

