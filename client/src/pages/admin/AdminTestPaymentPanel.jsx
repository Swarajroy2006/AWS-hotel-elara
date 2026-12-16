import { useState } from 'react';
import { CurrencyCircleDollarIcon } from '@phosphor-icons/react';
import Button from '../../components/common/Button.jsx';
import RazorpayBadge from '../../components/common/RazorpayBadge.jsx';
import { createAdminTestPaymentOrder, verifyAdminTestPayment } from '../../services/api/adminService.js';
import { openRazorpayCheckout } from '../../services/payments/razorpayCheckout.js';
import { getApiErrorMessage } from '../../services/api/request.js';
import { formatCurrency } from '../../utils/formatters.js';

function AdminTestPaymentPanel() {
  const [amount, setAmount] = useState('');
  const [amountError, setAmountError] = useState('');
  const [requestError, setRequestError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [result, setResult] = useState(null);

  const reset = () => {
    setResult(null);
    setAmountError('');
    setRequestError('');
    setNotice('');
  };

  const startPayment = async (event) => {
    event.preventDefault();
    const rupees = Number(amount);
    if (!Number.isSafeInteger(rupees) || rupees < 1 || !Number.isSafeInteger(rupees * 100)) {
      setAmountError('Enter a whole amount of at least ₹1.');
      return;
    }

    setAmountError('');
    setRequestError('');
    setNotice('');
    setBusy(true);
    try {
      const checkout = await createAdminTestPaymentOrder(rupees);
      setCheckoutOpen(true);
      await openRazorpayCheckout(checkout, {
        onSuccess: async (paymentResponse) => {
          try {
            const verified = await verifyAdminTestPayment(paymentResponse);
            setResult(verified);
            setRequestError('');
          } catch (error) {
            setRequestError(getApiErrorMessage(error, 'Razorpay could not verify a captured payment.'));
          } finally {
            setCheckoutOpen(false);
            setBusy(false);
          }
        },
        onFailure: (failure) => {
          setRequestError(
            failure?.error?.description || 'Razorpay reports that the payment was not completed.'
          );
          setCheckoutOpen(false);
          setBusy(false);
        },
        onDismiss: () => {
          setNotice('Checkout closed. No payment was confirmed.');
          setCheckoutOpen(false);
          setBusy(false);
        },
      });
    } catch (error) {
      setRequestError(getApiErrorMessage(error, 'Razorpay Checkout could not be opened.'));
      setCheckoutOpen(false);
      setBusy(false);
    }
  };

  return (
    <section className="space-y-6" aria-labelledby="test-payment-title">
      <header>
        <h2 id="test-payment-title" className="font-display text-3xl text-elara-dark">
          Test payment
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-elara-muted">
          Enter an amount and complete Razorpay Standard Checkout using Test Mode payment details.
          This does not create a hotel booking or charge real money.
        </p>
      </header>

      <section className="max-w-2xl rounded-xl border elara-hairline bg-white p-5 shadow-card sm:p-7" aria-label="Razorpay test payment">
        <div className="flex items-center gap-3 border-b elara-hairline pb-5">
          <CurrencyCircleDollarIcon className="h-5 w-5 text-elara-forest" aria-hidden="true" />
          <div>
            <h3 className="font-display text-xl text-elara-dark">Razorpay Standard Checkout</h3>
            <p className="mt-1 text-xs text-elara-muted">Test Mode · no real charge</p>
          </div>
        </div>

        {result ? (
          <div role="status" className="mt-5 border-l-2 border-elara-forest bg-elara-forest/5 p-5">
            <p className="font-display text-2xl text-elara-forest">Payment captured · Test Mode</p>
            <p className="mt-2 text-sm text-elara-dark">
              Amount: {formatCurrency(result.amount / 100, result.currency)}
            </p>
            <p className="mt-1 break-all text-xs text-elara-muted">Payment ID: {result.paymentId}</p>
            <p className="mt-3 text-sm leading-6 text-elara-muted">
              Verified by the server with Razorpay. Test Mode does not move real money.
            </p>
            <Button type="button" variant="outline" className="mt-5" onClick={reset}>
              Test another payment
            </Button>
          </div>
        ) : (
          <form onSubmit={startPayment} className="mt-5 space-y-4">
            <label htmlFor="test-payment-amount" className="block text-sm font-medium text-elara-dark">
              Amount (INR)
              <input
                id="test-payment-amount"
                name="amount"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                aria-invalid={Boolean(amountError)}
                aria-describedby={amountError ? 'test-payment-amount-error' : 'test-payment-disclaimer'}
                className="mt-2 w-full rounded-lg border border-elara-forest/25 bg-elara-ivory/40 px-3.5 py-3 text-elara-dark focus:border-elara-forest/60 focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-elara-forest"
                required
              />
            </label>
            {amountError && (
              <p id="test-payment-amount-error" role="alert" className="text-sm text-red-800">
                {amountError}
              </p>
            )}
            {requestError && (
              <p role="alert" className="text-sm text-red-800">{requestError}</p>
            )}
            {notice && <p role="status" className="text-sm text-elara-muted">{notice}</p>}
            {!amountError && (
              <p id="test-payment-disclaimer" className="text-xs leading-5 text-elara-muted">
                Test Mode keys are required. The server verifies each successful payment before it is shown here.
              </p>
            )}
            <div className="flex justify-start">
              <RazorpayBadge />
            </div>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? (checkoutOpen ? 'Checkout is open…' : 'Preparing checkout…') : 'Pay'}
            </Button>
          </form>
        )}
      </section>
    </section>
  );
}

export default AdminTestPaymentPanel;
