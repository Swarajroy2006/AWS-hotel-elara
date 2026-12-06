import { AsyncLocalStorage } from 'node:async_hooks';

const requestContextStorage = new AsyncLocalStorage();

export function runWithRequestContext(context, fn) {
  return requestContextStorage.run({ ...context }, fn);
}

export function getRequestContext() {
  return requestContextStorage.getStore() || null;
}

export function getRequestId() {
  return requestContextStorage.getStore()?.requestId || null;
}

export function updateRequestContext(patch) {
  const store = requestContextStorage.getStore();
  if (!store || !patch || typeof patch !== 'object') return;
  Object.assign(store, patch);
}
