import { useState } from 'react';
import { CircleDollarSign } from 'lucide-react';
import Button from '../../components/common/Button.jsx';
import { formatCurrency } from '../../utils/formatters.js';

function AdminTestPaymentPanel() {
  const [amount, setAmount] = useState('');
  const [amountError, setAmountError] = useState('');
  const [stage, setStage] = useState('amount');
  const [outcome, setOutcome] = useState('');

  const startPayment = (event) => {
    event.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isSafeInteger(numericAmount) || numericAmount < 1) {
      setAmountError('Enter a whole amount greater than zero.');
      return;
    }
    setAmountError('');
    setStage('outcome');
  };

  const finishPayment = (result) => {
    setOutcome(result);
    setStage('result');
  };

  const reset = () => {
    setStage('amount');
    setOutcome('');
    setAmountError('');
  };

  const formattedAmount = formatCurrency(Number(amount), 'INR');
  const succeeded = outcome === 'success';

  return (
    <section className="space-y-6" aria-labelledby="test-payment-title">
      <header>
        <h2 id="test-payment-title" className="font-display text-3xl text-elara-dark">
          Test payment
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-elara-muted">
          Enter an amount, then choose the result to test the payment screen. This simulation does not charge or transfer money.
        </p>
      </header>

      <section className="max-w-2xl border elara-hairline bg-white p-5 sm:p-7" aria-label="Payment simulation">
        <div className="flex items-center gap-3 border-b elara-hairline pb-5">
          <CircleDollarSign className="h-5 w-5 text-elara-forest" aria-hidden="true" />
          <div>
            <h3 className="font-display text-xl text-elara-dark">Payment test</h3>
            <p className="mt-1 text-xs text-elara-muted">Simulation only · no payment provider</p>
          </div>
        </div>

        {stage === 'amount' && (
          <form onSubmit={startPayment} className="mt-5 space-y-4">
            <label htmlFor="test-payment-amount" className="block text-sm font-medium text-elara-dark">
              Amount (INR)
              <input
                id="test-payment-amount"
                name="amount"
                type="number"
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                aria-invalid={Boolean(amountError)}
                aria-describedby={amountError ? 'test-payment-amount-error' : 'test-payment-disclaimer'}
                className="mt-2 w-full rounded-sm border border-elara-forest/25 bg-white px-3 py-3 text-elara-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
              />
            </label>
            {amountError ? (
              <p id="test-payment-amount-error" role="alert" className="text-sm text-red-800">
                {amountError}
              </p>
            ) : (
              <p id="test-payment-disclaimer" className="text-xs leading-5 text-elara-muted">
                No transaction will be sent to a bank or payment provider.
              </p>
            )}
            <Button type="submit" variant="primary">
              Pay
            </Button>
          </form>
        )}

        {stage === 'outcome' && (
          <div className="mt-5 space-y-5">
            <div className="flex items-center justify-between gap-4 border-b elara-hairline pb-4">
              <p className="text-sm text-elara-muted">Test amount</p>
              <p className="font-display text-2xl text-elara-dark">{formattedAmount}</p>
            </div>
            <div>
              <h4 className="font-medium text-elara-dark">Choose the payment result</h4>
              <p className="mt-1 text-sm text-elara-muted">
                Select what the person testing the payment should see.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button type="button" variant="primary" onClick={() => finishPayment('success')}>
                Simulate success
              </Button>
              <Button type="button" variant="outline" onClick={() => finishPayment('failure')}>
                Simulate failure
              </Button>
            </div>
            <button
              type="button"
              onClick={reset}
              className="text-sm text-elara-muted underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
            >
              Change amount
            </button>
          </div>
        )}

        {stage === 'result' && (
          <div
            role={succeeded ? 'status' : 'alert'}
            className={`mt-5 border-l-2 p-5 ${
              succeeded ? 'border-elara-forest bg-elara-forest/5' : 'border-red-700 bg-red-50'
            }`}
          >
            <p className={`font-display text-2xl ${succeeded ? 'text-elara-forest' : 'text-red-900'}`}>
              Payment {succeeded ? 'successful' : 'failed'} · simulated
            </p>
            <p className="mt-2 text-sm text-elara-dark">Amount: {formattedAmount}</p>
            <p className="mt-2 text-sm leading-6 text-elara-muted">
              No money was charged or transferred. This test did not create a booking or payment record.
            </p>
            <Button type="button" variant="outline" className="mt-5" onClick={reset}>
              Test another payment
            </Button>
          </div>
        )}
      </section>
    </section>
  );
}

export default AdminTestPaymentPanel;
