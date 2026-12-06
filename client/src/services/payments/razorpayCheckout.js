const CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
let checkoutScriptPromise;

function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (!checkoutScriptPromise) {
    checkoutScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = CHECKOUT_SCRIPT_URL;
      script.async = true;
      script.onload = () => {
        if (window.Razorpay) resolve(window.Razorpay);
        else {
          checkoutScriptPromise = undefined;
          reject(new Error('Razorpay Checkout did not initialize.'));
        }
      };
      script.onerror = () => {
        checkoutScriptPromise = undefined;
        reject(new Error('Razorpay Checkout could not be loaded.'));
      };
      document.head.appendChild(script);
    });
  }
  return checkoutScriptPromise;
}

export async function openRazorpayCheckout(
  checkout,
  { onSuccess, onFailure, onDismiss, prefill = checkout.prefill } = {}
) {
  const Razorpay = await loadRazorpayCheckout();
  const checkoutWindow = new Razorpay({
    key: checkout.keyId,
    amount: checkout.amount,
    currency: checkout.currency,
    name: checkout.name,
    description: checkout.description,
    order_id: checkout.orderId,
    prefill,
    theme: { color: '#315b46' },
    handler: async (result) => {
      try {
        await onSuccess(result);
      } catch (error) {
        onFailure(error);
      }
    },
    modal: {
      ondismiss: onDismiss,
    },
  });
  checkoutWindow.on('payment.failed', onFailure);
  checkoutWindow.open();
}
