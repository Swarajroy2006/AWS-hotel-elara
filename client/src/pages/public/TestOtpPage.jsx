import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../components/common/Button.jsx';
import { ROUTES } from '../../constants/routes.js';
import { sendTestOtp, verifyTestOtp } from '../../services/api/testOtpService.js';

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

function TestOtpPage() {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [verified, setVerified] = useState(false);
  const [nowSeconds, setNowSeconds] = useState(Math.floor(Date.now() / 1000));
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [showAccountPhoneLink, setShowAccountPhoneLink] = useState(false);

  useEffect(() => {
    if (!challenge || verified) return undefined;
    const timer = window.setInterval(() => {
      setNowSeconds(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [challenge, verified]);

  const resendIn = challenge ? Math.max(0, challenge.resendAfterEpoch - nowSeconds) : 0;
  const expiresIn = challenge ? Math.max(0, challenge.expiresAtEpoch - nowSeconds) : 0;

  const handleSend = async (event) => {
    event.preventDefault();
    setWorking(true);
    setErrorMessage('');
    setShowAccountPhoneLink(false);
    setMessage('');
    try {
      const result = await sendTestOtp(phoneNumber);
      setChallenge(result);
      setCode('');
      setNowSeconds(Math.floor(Date.now() / 1000));
      setMessage(result.message);
    } catch (error) {
      setShowAccountPhoneLink([
        'TEST_OTP_ADMIN_PHONE_REQUIRED',
        'TEST_OTP_ADMIN_PHONE_ONLY',
      ].includes(error.response?.data?.error?.code));
      setErrorMessage(
        error.response?.data?.error?.message || 'The test OTP could not be sent.'
      );
    } finally {
      setWorking(false);
    }
  };

  const handleVerify = async (event) => {
    event.preventDefault();
    setWorking(true);
    setErrorMessage('');
    setShowAccountPhoneLink(false);
    setMessage('');
    try {
      const result = await verifyTestOtp(phoneNumber, code);
      setVerified(true);
      setMessage(result.message);
    } catch (error) {
      setShowAccountPhoneLink([
        'TEST_OTP_ADMIN_PHONE_REQUIRED',
        'TEST_OTP_ADMIN_PHONE_ONLY',
      ].includes(error.response?.data?.error?.code));
      setErrorMessage(
        error.response?.data?.error?.message || 'The verification code could not be confirmed.'
      );
    } finally {
      setWorking(false);
    }
  };

  const startAnotherTest = () => {
    setPhoneNumber('');
    setCode('');
    setChallenge(null);
    setVerified(false);
    setMessage('');
    setErrorMessage('');
    setShowAccountPhoneLink(false);
  };

  return (
    <main className="min-h-screen bg-elara-ivory text-elara-charcoal">
      <div className="mx-auto max-w-5xl px-5 pb-16 sm:px-8">
        <div className="flex items-center justify-between border-b border-elara-forest/15 py-5">
          <Link to="/" className="font-display text-xl text-elara-dark">
            Hotel Elara
          </Link>
          <span className="rounded-full border border-elara-gold/60 px-3 py-1 font-ui text-xs text-elara-dark">
            {import.meta.env.DEV ? 'Development only' : 'Administrator only'}
          </span>
        </div>

        <div className="grid gap-12 py-12 md:grid-cols-[minmax(0,1.1fr)_minmax(300px,0.9fr)] md:gap-16 md:py-20">
          <section>
            <p className="mb-4 font-ui text-sm font-medium text-elara-forest">
              SMS delivery check
            </p>
            <h1 className="max-w-xl font-display text-4xl leading-tight text-elara-dark sm:text-5xl">
              Test a mobile verification code
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-elara-muted">
              {import.meta.env.DEV
                ? 'Send a real IndiaHost OTP to an Indian mobile number and verify the code against the server-side database record.'
                : 'Send a real IndiaHost OTP to the verified mobile number on your administrator account. Other numbers are blocked in production.'}
            </p>

            <div className="mt-10 border-l-2 border-elara-gold pl-5">
              <p className="font-medium text-elara-dark">Code timing</p>
              <p className="mt-2 text-sm leading-6 text-elara-muted">
                Codes expire after five minutes. Resend is available after one minute;
                before the three-minute mark it reuses the current code, then rotates
                to a fresh code with a new five-minute expiry.
              </p>
            </div>
          </section>

          <section className="border-t border-elara-forest/20 pt-7 md:border-t-0 md:border-l md:pl-10 md:pt-0">
            <form onSubmit={handleSend} className="space-y-4">
              <div>
                <label htmlFor="test-otp-phone" className="mb-2 block text-sm font-medium text-elara-dark">
                  Indian mobile number
                </label>
                <div className="flex">
                  <span className="inline-flex items-center border border-r-0 border-elara-forest/20 bg-elara-cream px-3 text-sm text-elara-dark">
                    +91
                  </span>
                  <input
                    id="test-otp-phone"
                    name="phoneNumber"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    pattern="[6-9][0-9]{9}"
                    maxLength={10}
                    value={phoneNumber}
                    onChange={(event) => setPhoneNumber(event.target.value.replace(/\D/g, '').slice(0, 10))}
                    readOnly={Boolean(challenge)}
                    placeholder="9876543210"
                    aria-describedby="test-otp-phone-help"
                    className="min-w-0 flex-1 border border-elara-forest/20 bg-white px-3.5 py-3 text-base text-elara-dark read-only:bg-elara-cream/60"
                    required
                  />
                </div>
                <p id="test-otp-phone-help" className="mt-2 text-xs leading-5 text-elara-muted">
                  {import.meta.env.DEV
                    ? 'Enter 10 digits, starting with 6–9.'
                    : 'Enter your verified administrator number: 10 digits, starting with 6–9.'}
                </p>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={working || phoneNumber.length !== 10 || resendIn > 0 || verified}
              >
                {working
                  ? 'Sending code…'
                  : challenge
                    ? resendIn > 0
                      ? `Resend available in ${formatTime(resendIn)}`
                      : 'Resend code'
                    : 'Send test code'}
              </Button>
            </form>

            {challenge && !verified && (
              <div className="mt-6 grid grid-cols-2 gap-4 border-y border-elara-forest/15 py-4 text-sm">
                <div>
                  <p className="text-xs text-elara-muted">Code expires in</p>
                  <p className="mt-1 font-medium tabular-nums text-elara-dark">{formatTime(expiresIn)}</p>
                </div>
                <div>
                  <p className="text-xs text-elara-muted">Next resend</p>
                  <p className="mt-1 font-medium tabular-nums text-elara-dark">
                    {resendIn ? formatTime(resendIn) : 'Available'}
                  </p>
                </div>
              </div>
            )}

            {challenge && !verified && (
              <form onSubmit={handleVerify} className="mt-7 space-y-4">
                <div>
                  <label htmlFor="test-otp-code" className="mb-2 block text-sm font-medium text-elara-dark">
                    Six-digit code
                  </label>
                  <input
                    id="test-otp-code"
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full border border-elara-forest/20 bg-white px-3.5 py-3 text-center font-ui text-2xl tracking-[0.35em] text-elara-dark"
                    required
                  />
                </div>
                <Button type="submit" variant="outline" size="lg" className="w-full" disabled={working || code.length !== 6}>
                  {working ? 'Checking code…' : 'Verify code'}
                </Button>
              </form>
            )}

            {challenge && !verified && (
              <Button type="button" variant="ghost" className="mt-3" onClick={startAnotherTest}>
                Use another number
              </Button>
            )}

            {errorMessage ? (
              <div
                role="alert"
                aria-live="polite"
                className="mt-5 border-l-2 border-red-700 py-1 pl-3 text-sm leading-6 text-red-800"
              >
                <p>{errorMessage}</p>
                {showAccountPhoneLink && (
                  <Link
                    to={ROUTES.GUEST_ACCOUNT}
                    className="mt-2 inline-block font-medium text-elara-dark underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
                  >
                    Check verified mobile in Account
                  </Link>
                )}
              </div>
            ) : message ? (
              <p
                role="status"
                aria-live="polite"
                className="mt-5 border-l-2 border-elara-forest py-1 pl-3 text-sm leading-6 text-elara-forest"
              >
                {message}
              </p>
            ) : null}

            {verified && (
              <div className="mt-6 border-t border-elara-forest/15 pt-5">
                <p className="text-sm text-elara-muted">This test code has been consumed.</p>
                <Button type="button" variant="ghost" className="mt-3" onClick={startAnotherTest}>
                  Start another test
                </Button>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

export default TestOtpPage;
