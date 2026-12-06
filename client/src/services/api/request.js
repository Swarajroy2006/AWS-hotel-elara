import httpClient from './httpClient.js';

const DEFAULT_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 250;

function isRetryable(error) {
  const method = (error.config?.method || 'get').toLowerCase();
  const status = error.response?.status;
  return ['get', 'head', 'options'].includes(method) && (!status || status >= 500);
}

function wait(delayMs) {
  return new Promise((resolve) => setTimeout(resolve, delayMs));
}

/**
 * Shared read request policy. Mutating requests are intentionally never retried.
 */
export async function request(config, options = {}) {
  const retries = options.retries ?? DEFAULT_RETRIES;
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;

  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await httpClient.request(config);
      return response.data;
    } catch (error) {
      if (attempt >= retries || !isRetryable(error)) throw error;
      await wait(retryDelayMs * (attempt + 1));
    }
  }
}

export function getApiErrorMessage(error, fallback) {
  return error.response?.data?.error?.message || error.message || fallback;
}
