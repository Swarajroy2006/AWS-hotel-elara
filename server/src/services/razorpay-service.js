import { createHmac, timingSafeEqual } from 'node:crypto';
import Razorpay from 'razorpay';
import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';
import { logger as defaultLogger } from '../utils/logger.js';

const NETWORK_ERROR_CODES = new Set([
  'ECONNABORTED',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  'ERR_NETWORK',
]);
const DNS_ERROR_CODES = new Set(['EAI_AGAIN', 'EAI_FAIL', 'ENODATA', 'ENOTFOUND']);
const TIMEOUT_ERROR_CODES = new Set([
  'ETIMEDOUT',
  'ESOCKETTIMEDOUT',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
]);

function providerErrorDetails(error) {
  const providerError = error?.error || error?.response?.data?.error;
  return providerError && typeof providerError === 'object' ? providerError : {};
}

function providerHttpStatus(error) {
  const status = error?.statusCode ?? error?.status ?? error?.response?.status;
  return Number.isInteger(status) && status >= 100 && status <= 599 ? status : null;
}

function providerErrorName(error, sensitiveValues) {
  return diagnosticValue(error?.name, /^[A-Za-z][A-Za-z0-9]{0,39}$/, sensitiveValues)
    ? error.name
    : 'ProviderError';
}

function diagnosticValue(value, pattern, sensitiveValues = []) {
  return typeof value === 'string' &&
    pattern.test(value) &&
    !/\d{8,}/.test(value) &&
    !sensitiveValues.some((sensitiveValue) => value.includes(sensitiveValue))
    ? value
    : undefined;
}

function networkCodes(error) {
  const codes = new Set();
  const visited = new Set();
  let current = error;
  while (current && !visited.has(current)) {
    visited.add(current);
    if (typeof current.code === 'string') codes.add(current.code.toUpperCase());
    current = current.cause;
  }
  return codes;
}

function classifyOrderFailure(error, sensitiveValues) {
  const status = providerHttpStatus(error);
  const providerError = providerErrorDetails(error);
  const providerCode = diagnosticValue(
    providerError.code,
    /^[A-Z][A-Z0-9_]{0,63}$/,
    sensitiveValues
  );
  const codes = networkCodes(error);

  if (
    error?.name === 'TimeoutError' ||
    error?.name === 'AbortError' ||
    (status !== null && [408, 504].includes(status)) ||
    [...codes].some((code) => TIMEOUT_ERROR_CODES.has(code))
  ) {
    return { category: 'timeout', code: 'RAZORPAY_TIMEOUT', status: 504, providerCode };
  }
  if (
    status === 401 ||
    status === 403 ||
    providerCode === 'AUTHENTICATION_ERROR'
  ) {
    return { category: 'authentication', code: 'RAZORPAY_AUTHENTICATION_FAILED', status: 503, providerCode };
  }
  if (status === 429 || (status !== null && status >= 500)) {
    return { category: 'service_error', code: 'RAZORPAY_SERVICE_ERROR', status: 503, providerCode };
  }
  if (
    (status !== null && status >= 400 && status < 500) ||
    ['BAD_REQUEST_ERROR', 'BAD_REQUEST_VALIDATION_FAILURE'].includes(providerCode)
  ) {
    return { category: 'invalid_request', code: 'RAZORPAY_INVALID_REQUEST', status: 502, providerCode };
  }
  if ([...codes].some((code) => DNS_ERROR_CODES.has(code))) {
    return { category: 'dns_failure', code: 'RAZORPAY_DNS_ERROR', status: 503, providerCode };
  }
  if (
    [...codes].some((code) => NETWORK_ERROR_CODES.has(code)) ||
    error?.name === 'AxiosError' ||
    error?.name === 'NetworkError'
  ) {
    return { category: 'network_failure', code: 'RAZORPAY_NETWORK_ERROR', status: 503, providerCode };
  }
  return { category: 'unknown_failure', code: 'RAZORPAY_ORDER_FAILED', status: 502, providerCode };
}

function orderFailureMessage(code) {
  const messages = {
    RAZORPAY_AUTHENTICATION_FAILED: 'Razorpay rejected the Test Mode payment credentials. Verify the configured Test Mode key pair.',
    RAZORPAY_INVALID_REQUEST: 'Razorpay rejected the order request. Check the amount, currency, receipt, and notes.',
    RAZORPAY_DNS_ERROR: 'The server could not resolve Razorpay. Check DNS and try again.',
    RAZORPAY_NETWORK_ERROR: 'The server could not connect to Razorpay. Try again.',
    RAZORPAY_TIMEOUT: 'Razorpay did not respond in time. Try again.',
    RAZORPAY_SERVICE_ERROR: 'Razorpay is temporarily unavailable. Try again.',
    RAZORPAY_ORDER_FAILED: 'Razorpay could not create the Test Mode payment order. Try again.',
  };
  return messages[code];
}

function logOrderFailure(logger, requestId, diagnostics) {
  logger.error('razorpay.order_create_failed', {
    requestId: typeof requestId === 'string' ? requestId : null,
    errorName: diagnostics.errorName,
    httpStatus: diagnostics.httpStatus,
    providerErrorCode: diagnostics.providerErrorCode,
    providerErrorSource: diagnostics.providerErrorSource,
    providerErrorStep: diagnostics.providerErrorStep,
    providerErrorReason: diagnostics.providerErrorReason,
    category: diagnostics.category,
  });
}

function matchesSignature(expected, supplied) {
  if (typeof supplied !== 'string' || !/^[a-f\d]{64}$/i.test(supplied)) return false;
  const expectedBytes = Buffer.from(expected, 'hex');
  const suppliedBytes = Buffer.from(supplied, 'hex');
  return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes);
}

export function createRazorpayService({
  config = environment.payment,
  clientFactory = (options) => new Razorpay(options),
  logger = defaultLogger,
} = {}) {
  let client;
  const sensitiveValues = [
    config.razorpayKeyId,
    config.razorpayKeySecret,
    config.razorpayWebhookSecret,
  ].filter((value) => typeof value === 'string' && value.length > 0);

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
    if (
      config.razorpayKeySecret.startsWith('acc_') ||
      config.razorpayKeySecret.startsWith('rzp_')
    ) {
      throw new AppError(
        503,
        'RAZORPAY_KEY_SECRET is set to a Razorpay ID (acc_... or rzp_...), not an API Key Secret. Copy the Key Secret from Razorpay Dashboard > Account & Settings > API Keys.',
        'RAZORPAY_AUTHENTICATION_FAILED'
      );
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

    async createOrder({ amount, currency, receipt, bookingId, testPaymentId, requestId }) {
      const apiClient = checkoutClient();
      const notes = {
        purpose: testPaymentId ? 'admin-test' : 'booking',
        ...(bookingId ? { bookingId } : {}),
        ...(testPaymentId ? { testPaymentId } : {}),
      };
      if (
        !Number.isSafeInteger(amount) ||
        amount < 1 ||
        typeof currency !== 'string' ||
        !/^[A-Z]{3}$/.test(currency) ||
        (testPaymentId && currency !== 'INR') ||
        typeof receipt !== 'string' ||
        receipt.length < 1 ||
        receipt.length > 40 ||
        Object.entries(notes).length > 15 ||
        Object.entries(notes).some(([key, value]) =>
          key.length > 256 || typeof value !== 'string' || value.length > 256
        )
      ) {
        throw new AppError(
          400,
          'The payment order details are invalid.',
          'INVALID_PAYMENT_ORDER'
        );
      }

      let order;
      try {
        order = await apiClient.orders.create({
          amount,
          currency,
          receipt,
          partial_payment: false,
          notes,
        });
      } catch (error) {
        const failure = classifyOrderFailure(error, sensitiveValues);
        const providerError = providerErrorDetails(error);
        const diagnostics = {
          errorName: providerErrorName(error, sensitiveValues),
          httpStatus: providerHttpStatus(error),
          providerErrorCode: failure.providerCode,
          providerErrorSource: diagnosticValue(
            providerError.source,
            /^[a-z][a-z0-9_]{0,63}$/,
            sensitiveValues
          ),
          providerErrorStep: diagnosticValue(
            providerError.step,
            /^[a-z][a-z0-9_]{0,63}$/,
            sensitiveValues
          ),
          providerErrorReason: diagnosticValue(
            providerError.reason,
            /^[a-z][a-z0-9_]{0,63}$/,
            sensitiveValues
          ),
          category: failure.category,
        };
        logOrderFailure(
          logger,
          diagnosticValue(requestId, /^[A-Za-z0-9._:-]{1,100}$/, sensitiveValues),
          diagnostics
        );
        throw new AppError(
          failure.status,
          orderFailureMessage(failure.code),
          failure.code,
          { cause: error }
        );
      }

      if (
        typeof order?.id !== 'string' ||
        !order.id ||
        order.amount !== amount ||
        order.currency !== currency ||
        order.status !== 'created'
      ) {
        const cause = new Error('Razorpay returned an order that did not match the request.');
        logOrderFailure(logger, diagnosticValue(requestId, /^[A-Za-z0-9._:-]{1,100}$/, sensitiveValues), {
          errorName: 'InvalidOrderResponse',
          httpStatus: null,
          category: 'invalid_order_response',
        });
        throw new AppError(
          502,
          'Razorpay returned an invalid payment order. Try again.',
          'RAZORPAY_ORDER_INVALID',
          { cause }
        );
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
