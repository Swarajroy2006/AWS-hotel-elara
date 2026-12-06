import Button from '../common/Button.jsx';
import { formatCurrency } from '../../utils/formatters.js';

function DemoPaymentDialog({ checkout, busy, onOutcome, onClose }) {
  const amount = formatCurrency(checkout.amount / 100, checkout.currency);
  const holdTime = new Date(checkout.holdExpiresAt).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-elara-dark/60 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-payment-title"
        className="w-full max-w-md overflow-hidden rounded-sm bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 bg-[#2b84ea] px-6 py-4 text-white sm:px-8">
          <div>
            <p className="font-medium">Hotel Elara</p>
            <p className="mt-0.5 text-xs text-white/85">Razorpay-style demo checkout</p>
          </div>
          <span className="rounded-sm border border-white/60 px-2 py-1 text-[10px] font-semibold tracking-wide">
            DEMO
          </span>
        </div>
        <div className="p-6 sm:p-8">
          <h2 id="demo-payment-title" className="font-display text-3xl text-elara-dark">
            Demo payment
          </h2>
          <p className="mt-3 text-sm leading-6 text-elara-muted">
            Choose an outcome to test the booking flow. No card details are collected and no money is charged or transferred.
          </p>
          <dl className="mt-5 space-y-3 border-y elara-hairline py-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-elara-muted">Stay</dt>
              <dd className="text-right font-medium text-elara-dark">{checkout.roomName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-elara-muted">Demo total</dt>
              <dd className="font-medium text-elara-dark">{amount}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-elara-muted">Room held until</dt>
              <dd className="font-medium text-elara-dark">{holdTime}</dd>
            </div>
          </dl>
          <div className="mt-5 space-y-3">
            <Button
              type="button"
              variant="primary"
              className="w-full"
              onClick={() => onOutcome('success')}
              disabled={busy}
              autoFocus
            >
              {busy ? 'Saving outcome…' : 'Simulate successful payment'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => onOutcome('failure')}
              disabled={busy}
            >
              Simulate failed payment
            </Button>
            <button
              type="button"
              className="w-full py-2 text-sm text-elara-muted underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
              onClick={onClose}
              disabled={busy}
            >
              Not now
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default DemoPaymentDialog;
