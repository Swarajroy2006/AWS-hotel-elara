import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';

export function createSmsAdapter(provider = null) {
  return {
    async sendOtp({ destination, code, purpose }) {
      if (!environment.sms.enabled || !provider) {
        throw new AppError(
          503,
          'Mobile delivery is pending SMS provider documentation and configuration.',
          'SMS_DELIVERY_PENDING'
        );
      }

      const controller = new AbortController();
      let timeout;
      try {
        const response = await Promise.race([
          provider.sendOtp({
            destination,
            code,
            purpose,
            senderId: environment.sms.senderId,
            entityId: environment.sms.entityId,
            templateId: environment.sms.templateId,
            signal: controller.signal,
          }),
          new Promise((_, reject) => {
            timeout = setTimeout(() => {
              controller.abort();
              const error = new Error('SMS provider request timed out.');
              error.name = 'TimeoutError';
              reject(error);
            }, 10000);
          }),
        ]);
        if (response?.accepted !== true || typeof response.reference !== 'string' || !response.reference) {
          throw new AppError(503, 'Mobile delivery could not be confirmed by the SMS provider.', 'SMS_DELIVERY_FAILED');
        }
        return { reference: response.reference };
      } catch (error) {
        const status = error.statusCode || error.status;
        console.warn('SMS provider request failed.', {
          purpose,
          destinationSuffix: destination.slice(-4),
          status: Number.isInteger(status) ? status : undefined,
          name: error.name || 'Error',
        });
        if (status === 429) {
          throw new AppError(429, 'The SMS provider is rate-limiting requests. Try again later.', 'SMS_PROVIDER_RATE_LIMITED');
        }
        if (error.name === 'AbortError' || error.name === 'TimeoutError') {
          throw new AppError(503, 'The SMS provider did not respond in time.', 'SMS_DELIVERY_TIMEOUT');
        }
        if (error instanceof AppError) throw error;
        throw new AppError(503, 'Mobile delivery could not be confirmed by the SMS provider.', 'SMS_DELIVERY_FAILED');
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}

export const smsAdapter = createSmsAdapter();
