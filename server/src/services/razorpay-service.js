import { createHmac, timingSafeEqual } from 'node:crypto';
import Razorpay from 'razorpay';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';

function matchesSignature(expected, supplied) {
  if (typeof supplied !== 'string' || !/^[a-f\d]{64}$/i.test(supplied)) return false;
  const expectedBytes = Buffer.from(expected, 'hex');
  const suppliedBytes = Buffer.from(supplied, 'hex');
  return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes);
}

export function createRazorpayService({
  config = environment.payment,
  clientFactory = (options) => new Razorpay(options),
} = {}) {
  let client;

  function checkoutClient() {
    if (config.mode !== 'test') {
      throw new AppError(503, 'Only Razorpay Test Mode payments are supported.', 'PAYMENT_MODE_UNSUPPORTED');
    }
    if (!config.razorpayKeyId || !config.razorpayKeySecret) {
      throw new AppError(
        503,
        'Test payments are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on the server.',
        'PAYMENT_NOT_CONFIGURED'
      );
    }
    if (!config.razorpayKeyId.startsWith('rzp_test_')) {
      throw new AppError(503, 'Only Razorpay Test Mode keys are accepted.', 'PAYMENT_MODE_UNSUPPORTED');
    }
    if (!client) {
      client = clientFactory({
        key_id: config.razorpayKeyId,
        key_secret: config.razorpayKeySecret,
      });
    }
    return client;
  }

  return Object.freeze({
    isCheckoutConfigured() {
      return config.mode === 'test' &&
        Boolean(config.razorpayKeyId?.startsWith('rzp_test_')) &&
        Boolean(config.razorpayKeySecret);
    },

    isWebhookConfigured() {
      return config.mode === 'test' && Boolean(config.razorpayWebhookSecret);
    },

    getCheckoutKeyId() {
      checkoutClient();
      return config.razorpayKeyId;
    },

    async createOrder({ amount, currency, receipt, bookingId, testPaymentId }) {
      const apiClient = checkoutClient();
      let order;
      try {
        order = await apiClient.orders.create({
          amount,
          currency,
          receipt,
          partial_payment: false,
          notes: {
            purpose: testPaymentId ? 'admin-test' : 'booking',
            ...(bookingId ? { bookingId } : {}),
            ...(testPaymentId ? { testPaymentId } : {}),
          },
        });
      } catch {
        throw new AppError(
          502,
          'Razorpay could not create the Test Mode payment order. Try again.',
          'RAZORPAY_ORDER_FAILED'
        );
      }

      if (
        !order?.id ||
        order.amount !== amount ||
        order.currency !== currency ||
        order.status !== 'created'
      ) {
        throw new AppError(502, 'Razorpay returned an invalid payment order.', 'RAZORPAY_ORDER_INVALID');
      }
      return order;
    },

    async fetchOrder(orderId) {
      try {
        return await checkoutClient().orders.fetch(orderId);
      } catch {
        throw new AppError(
          502,
          'Razorpay could not verify the payment order. Try again.',
          'RAZORPAY_VERIFICATION_FAILED'
        );
      }
    },

    async fetchPayment(paymentId) {
      try {
        return await checkoutClient().payments.fetch(paymentId);
      } catch {
        throw new AppError(
          502,
          'Razorpay could not verify the payment. Try again.',
          'RAZORPAY_VERIFICATION_FAILED'
        );
      }
    },

    verifyCheckoutSignature(orderId, paymentId, suppliedSignature) {
      checkoutClient();
      const expected = createHmac('sha256', config.razorpayKeySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');
      return matchesSignature(expected, suppliedSignature);
    },

    verifyWebhookSignature(rawBody, suppliedSignature) {
      if (config.mode !== 'test') {
        throw new AppError(503, 'Only Razorpay Test Mode webhooks are supported.', 'PAYMENT_MODE_UNSUPPORTED');
      }
      if (!config.razorpayWebhookSecret) {
        throw new AppError(
          503,
          'Razorpay webhooks are not configured. Set RAZORPAY_WEBHOOK_SECRET on the server.',
          'PAYMENT_WEBHOOK_NOT_CONFIGURED'
        );
      }
      const expected = createHmac('sha256', config.razorpayWebhookSecret)
        .update(rawBody)
        .digest('hex');
      return matchesSignature(expected, suppliedSignature);
    },
  });
}

export const razorpayService = createRazorpayService();
