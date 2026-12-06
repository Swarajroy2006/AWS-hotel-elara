import { randomUUID } from 'node:crypto';
import { AppError } from '../utils/app-error.js';

export function createRefundProvider({ fetchImpl = globalThis.fetch } = {}) {
  return {
    async issueRefund({ booking, amountPaise, reason, idempotencyKey }) {
      const razorpayKeyId = process.env.RAZORPAY_KEY_ID || '';
      const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET || '';
      const providerPaymentId = booking.razorpayPaymentId || '';

      if (providerPaymentId && razorpayKeyId && razorpayKeySecret) {
        const auth = Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString('base64');
        const response = await fetchImpl(
          `https://api.razorpay.com/v1/payments/${encodeURIComponent(providerPaymentId)}/refund`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${auth}`,
              'Content-Type': 'application/json',
              'X-Razorpay-Idempotency': idempotencyKey,
            },
            body: JSON.stringify({
              amount: amountPaise,
              notes: {
                bookingId: booking.bookingId,
                reason: String(reason || '').slice(0, 200),
              },
            }),
          }
        );

        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.id) {
          throw new AppError(
            502,
            payload?.error?.description || 'Razorpay refund request failed.',
            'REFUND_PROVIDER_FAILED'
          );
        }
        return {
          provider: 'RAZORPAY_TEST',
          providerRefundId: payload.id,
          amountPaise: Number(payload.amount ?? amountPaise),
          status: 'PROCESSED',
          processedAt: new Date().toISOString(),
        };
      }

      return {
        provider: 'DEMO_SIMULATION',
        providerRefundId: `rfnd_demo_${randomUUID().slice(0, 12)}`,
        amountPaise,
        status: 'PROCESSED',
        processedAt: new Date().toISOString(),
      };
    },
  };
}

export const defaultRefundProvider = createRefundProvider();
