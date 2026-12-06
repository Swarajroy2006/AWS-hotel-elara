import { CircleDollarSign, RefreshCw, ShieldCheck } from 'lucide-react';
import Button from '../../components/common/Button.jsx';

function AdminTestPaymentPanel({ onRefresh, refreshing }) {
  return (
    <section className="space-y-6" aria-labelledby="test-payment-title">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 id="test-payment-title" className="font-display text-3xl text-elara-dark">
            Demo payments
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-elara-muted">
            Guest checkout uses a local simulation. There is no payment provider, credential, or real transaction.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onRefresh} disabled={refreshing}>
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          {refreshing ? 'Refreshing…' : 'Refresh status'}
        </Button>
      </header>

      <div className="flex items-start gap-4 border-l-2 border-elara-forest bg-white p-5">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-elara-forest" aria-hidden="true" />
        <div>
          <p className="font-medium text-elara-dark">Payment simulation is active</p>
          <p className="mt-1 text-sm leading-6 text-elara-muted">
            Guests can simulate success or failure. A successful simulation confirms the booking and holds the room nights;
            it does not collect money.
          </p>
        </div>
      </div>

      <section className="border elara-hairline bg-white px-5 sm:px-7" aria-label="Demo payment details">
        <div className="flex items-center gap-3 border-b elara-hairline py-5">
          <CircleDollarSign className="h-5 w-5 text-elara-forest" aria-hidden="true" />
          <h3 className="font-display text-xl text-elara-dark">Current behavior</h3>
        </div>
        <div className="grid gap-4 py-5 text-sm sm:grid-cols-3">
          <div>
            <p className="text-elara-muted">Mode</p>
            <p className="mt-1 font-medium text-elara-dark">Simulation only</p>
          </div>
          <div>
            <p className="text-elara-muted">Payment provider</p>
            <p className="mt-1 font-medium text-elara-dark">None</p>
          </div>
          <div>
            <p className="text-elara-muted">Money collected</p>
            <p className="mt-1 font-medium text-elara-dark">No</p>
          </div>
        </div>
      </section>
    </section>
  );
}

export default AdminTestPaymentPanel;
