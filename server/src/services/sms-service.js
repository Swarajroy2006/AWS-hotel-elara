import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';

export function createIndiaHostProvider({
  apiUrl,
  username,
  key,
  fetchImpl = fetch,
}) {
  return {
    async sendOtp({ destination, code, signal }) {
      const endpoint = new URL(apiUrl);
      if (endpoint.protocol !== 'https:') {
        throw new AppError(503, 'The SMS provider endpoint must use HTTPS.', 'SMS_DELIVERY_FAILED');
      }

      const providerMobile = destination.replace(/^\+91/, '');
      const body = new URLSearchParams({
        mobile: providerMobile,
        otp: code,
        user: username,
        key,
      });
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
        signal,
      });
      const providerResponse = (await response.text()).trim();
      if (!response.ok || providerResponse !== 'SUCCESS') {
        const error = new Error('IndiaHost did not confirm OTP delivery.');
        error.statusCode = response.status;
        error.providerCode = providerResponse || 'EMPTY_RESPONSE';
        if (['INVALID KEY', 'LOW BALANCE', 'INVALID MOBILE', 'MISSING PARAM'].includes(providerResponse)) {
          error.providerCode = providerResponse;
        }
        throw error;
      }

      return { accepted: true };
    },
  };
}

const indiaHostProvider = createIndiaHostProvider({
  apiUrl: environment.sms.apiUrl,
  username: environment.sms.username,
  key: environment.sms.key,
});

export function createSmsAdapter(provider = indiaHostProvider) {
  return {
    async sendOtp({ destination, code, purpose }) {
      if (!environment.sms.enabled || !provider) {
        throw new AppError(
          503,
          'Mobile delivery is pending SMS provider credentials.',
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
            signal: controller.signal,
          }),
          new Promise((_, reject) => {
            timeout = setTimeout(() => {
              controller.abort();
              const error = new Error('SMS provider request timed out.');
              error.name = 'TimeoutError';
              reject(error);
            }, environment.sms.timeoutSeconds * 1000);
          }),
        ]);
        if (response?.accepted !== true ||
          (response.reference !== undefined &&
            (typeof response.reference !== 'string' || !response.reference))) {
          throw new AppError(503, 'Mobile delivery could not be confirmed by the SMS provider.', 'SMS_DELIVERY_FAILED');
        }
        return response.reference ? { reference: response.reference } : {};
      } catch (error) {
        const status = error.statusCode || error.status;
        console.warn('SMS provider request failed.', {
          purpose,
          destinationSuffix: destination.slice(-4),
          status: Number.isInteger(status) ? status : undefined,
          providerCode: error.providerCode,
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
