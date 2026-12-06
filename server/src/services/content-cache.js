import { createHash } from 'node:crypto';

/**
 * Bounded in-process cache for published public editorial content.
 *
 * Replaceable interface: implement { get, set, invalidate, invalidateAll, size }
 * (e.g. backed by Redis/ElastiCache) for multi-instance production deployments
 * that require shared immediate invalidation instead of short-TTL eventual consistency.
 */
export function createContentCache({ maxEntries = 100, ttlMs = 60_000 } = {}) {
  const store = new Map();

  function isExpired(entry) {
    return Date.now() > entry.expiresAt;
  }

  function get(key) {
    const entry = store.get(key);
    if (!entry) return null;
    if (isExpired(entry)) {
      store.delete(key);
      return null;
    }
    // Refresh LRU order
    store.delete(key);
    store.set(key, entry);
    return entry;
  }

  function set(key, payload, { lastModified = new Date().toISOString() } = {}) {
    if (store.has(key)) {
      store.delete(key);
    } else if (store.size >= maxEntries) {
      const oldestKey = store.keys().next().value;
      if (oldestKey !== undefined) store.delete(oldestKey);
    }

    const serialized = JSON.stringify(payload);
    const etag = `"${createHash('sha256').update(serialized).digest('base64url').slice(0, 27)}"`;
    const entry = {
      payload,
      etag,
      lastModified: new Date(lastModified).toUTCString(),
      expiresAt: Date.now() + ttlMs,
    };
    store.set(key, entry);
    return entry;
  }

  function invalidate(prefix) {
    if (!prefix) {
      store.clear();
      return;
    }
    for (const key of store.keys()) {
      if (key === prefix || key.startsWith(`${prefix}:`)) {
        store.delete(key);
      }
    }
  }

  function invalidateAll() {
    store.clear();
  }

  return {
    get,
    set,
    invalidate,
    invalidateAll,
    get size() {
      return store.size;
    },
  };
}

export const publicContentCache = createContentCache();
