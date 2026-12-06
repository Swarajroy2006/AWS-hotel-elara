import { AppError } from './app-error.js';

export function encodeCursor(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const serialized = JSON.stringify({ v: 1, ...payload });
  return Buffer.from(serialized, 'utf8').toString('base64url');
}

export function decodeCursor(cursor) {
  if (!cursor) return null;
  if (typeof cursor !== 'string' || cursor.length > 1024) {
    throw new AppError(400, 'Invalid pagination cursor.', 'PAGINATION_CURSOR_INVALID');
  }
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) {
      throw new Error('Unsupported cursor version');
    }
    return parsed;
  } catch {
    throw new AppError(400, 'Invalid pagination cursor.', 'PAGINATION_CURSOR_INVALID');
  }
}
