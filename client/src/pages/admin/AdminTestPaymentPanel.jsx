import { CircleDollarSign, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react';
import Button from '../../components/common/Button.jsx';

function ReadinessRow({ label, ready, readyText, missingText }) {
  return (
    <div className="flex flex-col gap-1 border-b elara-hairline py-4 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-sm font-medium text-elara-dark">{label}</span>
      <span className={`text-sm ${ready ? 'text-elara-forest' : 'text-amber-800'}`}>
        {ready ? readyText : missingText}
      </span>
    </div>
  );
}

function AdminTestPaymentPanel({ paymentMode, paymentConfigured, onRefresh, refreshing }) {
  const testModeEnabled = paymentMode === 'test';
  const checkoutReady = testModeEnabled && paymentConfigured;

  return (
    <section className="space-y-6" aria-labelledby="test-payment-title">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 id="test-payment-title" className="font-display text-3xl text-elara-dark">
            Test payment setup
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-elara-muted">
            Check whether the server is ready for Razorpay Test Mode checkout. This page
            does not create a payment order, booking, or room hold.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onRefresh} disabled={refreshing}>
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          {refreshing ? 'Refreshing…' : 'Refresh status'}
        </Button>
      </header>

      <div
        className={`flex items-start gap-4 border-l-2 p-5 ${
          checkoutReady
            ? 'border-elara-forest bg-white'
            : 'border-amber-600 bg-white'
        }`}
      >
        {checkoutReady ? (
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-elara-forest" aria-hidden="true" />
        ) : (
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
        )}
        <div>
          <p className="font-medium text-elara-dark">
            {checkoutReady ? 'Test checkout credentials are ready' : 'Test checkout setup is incomplete'}
          </p>
          <p className="mt-1 text-sm leading-6 text-elara-muted">
            {checkoutReady
              ? 'The server reports Test Mode and a Test Mode API key with its secret. No credentials are shown here.'
              : 'Set the required Test Mode values on the server, restart the API, then refresh this status.'}
          </p>
        </div>
      </div>

      <section className="border elara-hairline bg-white px-5 sm:px-7" aria-label="Payment readiness">
        <div className="flex items-center gap-3 border-b elara-hairline py-5">
          <CircleDollarSign className="h-5 w-5 text-elara-forest" aria-hidden="true" />
          <h3 className="font-display text-xl text-elara-dark">Server readiness</h3>
        </div>
        <ReadinessRow
          label="Payment mode"
          ready={testModeEnabled}
          readyText="Test Mode"
          missingText={`Unexpected mode: ${paymentMode || 'unknown'}`}
        />
        <ReadinessRow
          label="Razorpay API credentials"
          ready={paymentConfigured}
          readyText="Test key and API secret are present"
          missingText="Test key or API secret is missing"
        />
      </section>

      <section className="border elara-hairline bg-white p-5 sm:p-7">
        <h3 className="font-display text-xl text-elara-dark">Webhook setup</h3>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-elara-muted">
          Confirm the webhook in the Razorpay Test Mode Dashboard. Point it to
          {' '}<code className="break-all rounded-sm bg-elara-ivory px-1.5 py-0.5 text-xs text-elara-dark">
            https://&lt;your-api-origin&gt;/api/webhooks/razorpay
          </code>
          {' '}and subscribe to <code>payment.captured</code> and <code>payment.failed</code>.
          Store its signing secret as <code>RAZORPAY_WEBHOOK_SECRET</code> on the server.
          This page does not inspect or reveal that secret.
        </p>
        <p className="mt-4 border-t elara-hairline pt-4 text-xs leading-5 text-elara-muted">
          Configure <code>PAYMENT_MODE=test</code>, an <code>rzp_test_</code> key ID, and
          {' '}<code>RAZORPAY_KEY_SECRET</code>. Never use live credentials for this integration.
        </p>
      </section>
    </section>
  );
}

export default AdminTestPaymentPanel;
