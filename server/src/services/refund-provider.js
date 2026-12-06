import { randomUUID } from 'node:crypto';
import { AppError } from '../utils/app-error.js';
import { logger } from '../utils/logger.js';
import { recordPaymentMetric } from '../observability/metrics.js';

export function createRefundProvider({ fetchImpl = globalThis.fetch } = {}) {
  return {
    async issueRefund({ booking, amountPaise, reason, idempotencyKey }) {
      const razorpayKeyId = process.env.RAZORPAY_KEY_ID || '';
      const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET || '';
      const providerPaymentId = booking.razorpayPaymentId || '';

      if (providerPaymentId && razorpayKeyId && razorpayKeySecret) {
        recordPaymentMetric('refund_attempts_total', { provider: 'razorpay_test' });
        const auth = Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString('base64');
        let response;
        try {
          response = await fetchImpl(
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
        } catch (error) {
          recordPaymentMetric('refund_failure_total', {
            provider: 'razorpay_test',
            outcome: 'failed',
            failure_code: error?.code || 'REFUND_NETWORK_ERROR',
          });
          logger.warn('refund.failed', { provider: 'razorpay_test', failureCode: error?.code || 'REFUND_NETWORK_ERROR' });
          throw error;
        }

        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.id) {
          recordPaymentMetric('refund_failure_total', {
            provider: 'razorpay_test',
            outcome: 'failed',
            failure_code: 'REFUND_PROVIDER_FAILED',
          });
          logger.warn('refund.failed', { provider: 'razorpay_test', failureCode: 'REFUND_PROVIDER_FAILED' });
          throw new AppError(
            502,
            payload?.error?.description || 'Razorpay refund request failed.',
            'REFUND_PROVIDER_FAILED'
          );
        }
        recordPaymentMetric('refund_success_total', { provider: 'razorpay_test', outcome: 'success' });
        logger.info('refund.succeeded', { provider: 'razorpay_test' });
        return {
          provider: 'RAZORPAY_TEST',
          providerRefundId: payload.id,
          amountPaise: Number(payload.amount ?? amountPaise),
          status: 'PROCESSED',
          processedAt: new Date().toISOString(),
        };
      }

      recordPaymentMetric('refund_attempts_total', { provider: 'simulation' });
      recordPaymentMetric('refund_success_total', { provider: 'simulation', outcome: 'simulated' });
      logger.info('refund.simulated', { provider: 'simulation', isSimulated: true });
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
