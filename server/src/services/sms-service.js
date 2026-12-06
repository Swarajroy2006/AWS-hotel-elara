import { environment } from '../config/environment.js';
import { AppError } from '../utils/app-error.js';
import { metricsRegistry, statusClass } from '../observability/metrics.js';
import { recordProviderOutcome } from '../observability/health.js';

const providerResponses = {
  SUCCESS: { category: 'success' },
  'INVALID KEY': {
    category: 'invalid_credentials',
    message: 'DLT PROVIDER rejected the configured user or API key. Check the server-side DLT PROVIDER credentials.',
  },
  'LOW BALANCE': {
    category: 'insufficient_balance',
    message: 'The DLT PROVIDER SMS balance is insufficient. Recharge the provider account.',
  },
  'INVALID MOBILE': {
    category: 'invalid_mobile',
    message: 'DLT PROVIDER rejected the mobile number. It expects +91 followed by 10 digits.',
  },
  'MISSING PARAM': {
    category: 'missing_parameters',
    message: 'DLT PROVIDER rejected the request because a required value is missing. Check the server configuration.',
  },
};
const providerErrorCategories = new Set([
  'invalid_credentials',
  'insufficient_balance',
  'invalid_mobile',
  'missing_parameters',
]);

function normalizeProviderText(value) {
  return String(value || '')
    .trim()
    .replace(/[.!]+$/g, '')
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function isSuccessfulProviderText(value) {
  const normalized = normalizeProviderText(value);
  return normalized === 'SUCCESS' ||
    /^(?:OTP|SMS) (?:SENT|DELIVERED|SUCCESSFULLY SENT|SUCCESSFULLY DELIVERED)$/.test(normalized) ||
    normalized === 'OTP SENT SUCCESSFULLY' ||
    normalized === 'OTP DELIVERED SUCCESSFULLY';
}

function hostnameFromUrl(value) {
  try {
    return new URL(value).hostname;
  } catch {
    return 'invalid-url';
  }
}

function networkErrorCategory(error) {
  const causes = [];
  const visited = new Set();
  let current = error;
  while (current && !visited.has(current)) {
    visited.add(current);
    if (typeof current.code === 'string') causes.push(current.code.toUpperCase());
    current = current.cause;
  }

  if (error?.name === 'TimeoutError' || error?.name === 'AbortError' ||
    causes.some((code) => ['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT'].includes(code))) {
    return 'timeout';
  }
  if (causes.some((code) => ['ENOTFOUND', 'EAI_AGAIN', 'EAI_FAIL', 'ENODATA'].includes(code))) {
    return 'dns_failure';
  }
  if (causes.some((code) =>
    /TLS|SSL|CERT|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code)
  )) {
    return 'tls_failure';
  }
  return 'network_failure';
}

function networkErrorMessage(category, timeoutSeconds) {
  if (category === 'timeout') {
    return `DLT PROVIDER did not respond within ${timeoutSeconds} seconds. Check provider availability and the configured timeout.`;
  }
  if (category === 'dns_failure') {
    return 'Could not resolve the DLT PROVIDER hostname. Check the API URL and outbound DNS.';
  }
  if (category === 'tls_failure') {
    return 'The TLS connection to DLT PROVIDER failed. Check the HTTPS endpoint and certificate trust.';
  }
  return 'Could not establish an HTTPS connection to DLT PROVIDER. Check Vercel outbound connectivity and provider availability.';
}

function responseContentType(response) {
  const contentType = response.headers?.get?.('content-type');
  return typeof contentType === 'string' ? contentType.slice(0, 128) : null;
}

function parseProviderResponse(responseText, contentType) {
  const trimmed = responseText.trim();
  if (!trimmed) return { category: 'empty_response' };

  let providerText = trimmed;
  if (/json/i.test(contentType || '') || ['{', '[', '"'].some((prefix) => trimmed.startsWith(prefix))) {
    try {
      providerText = JSON.parse(trimmed);
    } catch (error) {
      if (error instanceof SyntaxError) return { category: 'malformed_json' };
      throw error;
    }
    if (typeof providerText === 'object' && providerText !== null) {
      const status = providerText.status ?? providerText.message ?? providerText.response ?? providerText.result;
      if (typeof status === 'string') providerText = status;
      else return { category: 'unexpected_response' };
    }
    if (typeof providerText !== 'string') return { category: 'unexpected_response' };
    providerText = providerText.trim();
  }

  if (isSuccessfulProviderText(providerText)) return { category: 'success', text: providerText };

  const parsed = providerResponses[normalizeProviderText(providerText)];
  return parsed ? { ...parsed, text: normalizeProviderText(providerText) } : { category: 'unexpected_response' };
}

function createProviderError(message, diagnostics) {
  const error = new Error(message);
  error.providerCategory = diagnostics.providerCategory;
  error.providerDiagnostics = diagnostics;
  error.statusCode = diagnostics.httpStatus;
  return error;
}

function makeDiagnostics({
  providerHostname,
  responseHostname = null,
  httpStatus = null,
  responseContentType: contentType = null,
  responseBodyLength = null,
  providerCategory,
  responseCategory = null,
  networkErrorCategory: networkCategory = null,
  requestDurationMs,
}) {
  return {
    providerHostname,
    responseHostname,
    httpStatus,
    responseContentType: contentType,
    responseBodyLength,
    providerCategory,
    responseCategory,
    networkErrorCategory: networkCategory,
    requestDurationMs,
  };
}

function logDiagnostics(logger, level, diagnostics) {
  const write = logger?.[level];
  if (typeof write === 'function') {
    write.call(logger, 'IndiaHost OTP provider request', diagnostics);
  }
}

export function createIndiaHostProvider({
  apiUrl,
  username,
  key,
  fetchImpl = fetch,
}) {
  const providerHostname = hostnameFromUrl(apiUrl);
  return {
    providerHostname,
    async sendOtp({ destination, code, signal, diagnosticContext }) {
      const requestStartedAt = Date.now();
      const duration = () => Math.max(0, Date.now() - requestStartedAt);
      let endpoint;
      try {
        endpoint = new URL(apiUrl);
      } catch {
        const diagnostics = makeDiagnostics({
          providerHostname,
          providerCategory: 'invalid_configuration',
          requestDurationMs: duration(),
        });
        throw createProviderError('The DLT PROVIDER API URL is invalid.', diagnostics);
      }
      if (endpoint.protocol !== 'https:') {
        const diagnostics = makeDiagnostics({
          providerHostname,
          providerCategory: 'invalid_configuration',
          requestDurationMs: duration(),
        });
        throw createProviderError('The DLT PROVIDER API endpoint must use HTTPS.', diagnostics);
      }

      const query = new URLSearchParams({
        mobile: destination,
        otp: Number(code),
        user: username,
        key,
      });
      endpoint.search = query.toString();
      let response;
      try {
        response = await fetchImpl(endpoint, {
          method: 'GET',
          signal,
        });
      } catch (error) {
        const category = networkErrorCategory(error);
        const diagnostics = makeDiagnostics({
          providerHostname,
          providerCategory: category,
          networkErrorCategory: category,
          requestDurationMs: duration(),
        });
        throw createProviderError(networkErrorMessage(category, environment.sms.timeoutSeconds), diagnostics);
      }

      const contentType = responseContentType(response);
      Object.assign(diagnosticContext || {}, {
        providerHostname,
        responseHostname: response.url ? hostnameFromUrl(response.url) : null,
        httpStatus: response.status,
        responseContentType: contentType,
      });
      let responseText;
      try {
        responseText = await response.text();
      } catch (error) {
        const category = networkErrorCategory(error);
        const diagnostics = makeDiagnostics({
          providerHostname,
          responseHostname: hostnameFromUrl(response.url) || null,
          httpStatus: response.status,
          responseContentType: contentType,
          providerCategory: 'response_read_failure',
          networkErrorCategory: category,
          requestDurationMs: duration(),
        });
        throw createProviderError(
          'The DLT PROVIDER response could not be read. Check the provider connection.',
          diagnostics
        );
      }

      const responseBodyLength = Buffer.byteLength(responseText, 'utf8');
      if (diagnosticContext) diagnosticContext.responseBodyLength = responseBodyLength;
      const parsedResponse = parseProviderResponse(responseText, contentType);
      const responseHostname = response.url ? hostnameFromUrl(response.url) : null;
      const commonDiagnostics = {
        providerHostname,
        responseHostname,
        httpStatus: response.status,
        responseContentType: contentType,
        responseBodyLength,
        responseCategory: parsedResponse.category,
        requestDurationMs: duration(),
      };

      if (response.status === 200 && parsedResponse.category === 'success') {
        return {
          accepted: true,
          diagnostics: makeDiagnostics({
            ...commonDiagnostics,
            providerCategory: 'success',
          }),
        };
      }

      let providerCategory = parsedResponse.category;
      let message = parsedResponse.message;
      if (parsedResponse.text && parsedResponse.category !== 'success') {
        message = providerResponses[parsedResponse.text]?.message;
      }
      if (response.status !== 200 && !message) {
        providerCategory = response.status === 429 ? 'rate_limited' : 'http_failure';
        message = responseBodyLength === 0
          ? `DLT PROVIDER returned HTTP ${response.status} with an empty response body. Check provider status and endpoint.`
          : `DLT PROVIDER returned HTTP ${response.status}. Check provider status and endpoint.`;
      } else if (parsedResponse.category === 'empty_response') {
        message = `DLT PROVIDER returned HTTP ${response.status} without a body. Its docs associate empty responses with an upstream timeout or unreachable service; check endpoint and ask provider to inspect logs.`;
      } else if (parsedResponse.category === 'malformed_json') {
        providerCategory = 'malformed_response';
        message = 'DLT PROVIDER returned malformed JSON. Check the provider response format.';
      } else if (parsedResponse.category === 'unexpected_response') {
        message = 'DLT PROVIDER returned an unrecognized response. Check the provider response format and status.';
      }

      const diagnostics = makeDiagnostics({
        ...commonDiagnostics,
        providerCategory,
      });
      throw createProviderError(message || 'DLT PROVIDER did not confirm OTP delivery.', diagnostics);
    },
  };
}

const indiaHostProvider = createIndiaHostProvider({
  apiUrl: environment.sms.apiUrl,
  username: environment.sms.username,
  key: environment.sms.key,
});

export function createSmsAdapter(provider = indiaHostProvider, {
  timeoutSeconds = environment.sms.timeoutSeconds,
  logger = console,
} = {}) {
  return {
    async sendOtp({ destination, code, purpose }) {
      if (!environment.sms.enabled || !provider) {
        logDiagnostics(logger, 'warn', makeDiagnostics({
          providerHostname: provider?.providerHostname || 'unknown',
          providerCategory: 'credentials_missing',
          requestDurationMs: 0,
        }));
        throw new AppError(
          503,
          'DLT PROVIDER credentials are not configured on the server.',
          'SMS_DELIVERY_PENDING'
        );
      }

      const requestStartedAt = Date.now();
      const providerHostname = provider.providerHostname || 'unknown';
      const diagnosticContext = {
        providerHostname,
        responseHostname: null,
        httpStatus: null,
        responseContentType: null,
        responseBodyLength: null,
        responseCategory: null,
      };
      const controller = new AbortController();
      let timeout;
      try {
        const response = await Promise.race([
          provider.sendOtp({
            destination,
            code,
            purpose,
            signal: controller.signal,
            diagnosticContext,
          }),
          new Promise((_, reject) => {
            timeout = setTimeout(() => {
              controller.abort();
              const error = new Error('SMS provider request timed out.');
              error.name = 'TimeoutError';
              reject(error);
            }, timeoutSeconds * 1000);
          }),
        ]);
        const diagnostics = makeDiagnostics({
          ...response.diagnostics,
          providerHostname: response.diagnostics?.providerHostname || providerHostname,
          providerCategory: 'success',
          requestDurationMs: Math.max(0, Date.now() - requestStartedAt),
        });
        if (response?.accepted !== true ||
          (response.reference !== undefined &&
            (typeof response.reference !== 'string' || !response.reference))) {
          const error = new AppError(503, 'DLT PROVIDER returned an invalid success result.', 'SMS_DELIVERY_FAILED');
          error.providerCategory = 'invalid_provider_result';
          error.providerDiagnostics = {
            ...diagnostics,
            providerCategory: 'invalid_provider_result',
          };
          throw error;
        }
        logDiagnostics(logger, 'info', diagnostics);
        metricsRegistry.incCounter('sms_send_attempts_total', {
          provider: 'indiahost',
          outcome: 'accepted',
          http_status_class: statusClass(diagnostics.httpStatus || 200),
          failure_category: 'none',
          environment: environment.nodeEnv,
        });
        metricsRegistry.observeHistogram('sms_request_duration_ms', {
          provider: 'indiahost',
          outcome: 'accepted',
          environment: environment.nodeEnv,
        }, diagnostics.requestDurationMs);
        recordProviderOutcome('sms', {
          outcome: 'accepted',
          latencyMs: diagnostics.requestDurationMs,
          verified: true,
        });
        return response.reference ? { reference: response.reference } : {};
      } catch (error) {
        const errorDiagnostics = error.providerDiagnostics || {};
        const status = error.statusCode || error.status || errorDiagnostics.httpStatus;
        const detectedNetworkCategory = errorDiagnostics.networkErrorCategory ||
          (status === 429 || error instanceof AppError || error.providerDiagnostics
            ? null
            : networkErrorCategory(error));
        const category = error.providerCategory ||
          errorDiagnostics.providerCategory ||
          (status === 429 ? 'rate_limited' : null) ||
          detectedNetworkCategory ||
          (error instanceof AppError ? 'configuration_error' : 'unknown_failure');
        const diagnostics = makeDiagnostics({
          ...diagnosticContext,
          ...errorDiagnostics,
          providerHostname: errorDiagnostics.providerHostname || providerHostname,
          httpStatus: errorDiagnostics.httpStatus ?? status ?? null,
          providerCategory: category,
          networkErrorCategory: detectedNetworkCategory,
          requestDurationMs: Math.max(0, Date.now() - requestStartedAt),
        });
        logDiagnostics(logger, 'warn', diagnostics);
        const isUnconfirmed = status === 200 && ['empty_response', 'unexpected_response'].includes(category);
        const outcome = isUnconfirmed ? 'unconfirmed' : 'failed';
        metricsRegistry.incCounter('sms_send_attempts_total', {
          provider: 'indiahost',
          outcome,
          http_status_class: diagnostics.httpStatus ? statusClass(diagnostics.httpStatus) : 'none',
          failure_category: category,
          environment: environment.nodeEnv,
        });
        metricsRegistry.observeHistogram('sms_request_duration_ms', {
          provider: 'indiahost',
          outcome,
          failure_category: category,
          environment: environment.nodeEnv,
        }, diagnostics.requestDurationMs);
        recordProviderOutcome('sms', {
          outcome,
          failureCategory: category,
          latencyMs: diagnostics.requestDurationMs,
          verified: false,
        });

        if (status === 429 && !providerErrorCategories.has(category)) {
          throw new AppError(429, 'The SMS provider is rate-limiting requests. Try again later.', 'SMS_PROVIDER_RATE_LIMITED');
        }
        if (category === 'timeout') {
          const message = error.providerDiagnostics
            ? error.message
            : networkErrorMessage('timeout', timeoutSeconds);
          throw new AppError(503, message, 'SMS_DELIVERY_TIMEOUT');
        }
        if (status === 200 && ['empty_response', 'unexpected_response'].includes(category)) {
          const message = category === 'empty_response'
            ? 'DLT PROVIDER returned HTTP 200 without a body. Delivery could not be confirmed.'
            : 'DLT PROVIDER returned HTTP 200 with an unrecognized response. Delivery could not be confirmed.';
          throw new AppError(
            503,
            message,
            'SMS_DELIVERY_UNCONFIRMED'
          );
        }
        if (error instanceof AppError) throw error;
        if (error.providerDiagnostics) {
          throw new AppError(503, error.message, 'SMS_DELIVERY_FAILED');
        }
        throw new AppError(
          503,
          networkErrorMessage(category, timeoutSeconds),
          'SMS_DELIVERY_FAILED'
        );
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}

export const smsAdapter = createSmsAdapter();
