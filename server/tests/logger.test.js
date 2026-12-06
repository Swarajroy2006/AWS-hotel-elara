import test from 'node:test';
import assert from 'node:assert/strict';
import { redact } from '../src/utils/logger.js';

test('redacts personal data and credentials recursively', () => {
  const value = redact({
    email: 'guest@example.com',
    phone: '+919876543210',
    otp: '123456',
    authorization: 'Bearer super-secret-token',
    nested: { message: 'contact guest@example.com or 9876543210' },
    safe: 'booking created',
  });
  const serialized = JSON.stringify(value);
  assert.doesNotMatch(serialized, /guest@example\.com|9876543210|123456|super-secret-token/);
  assert.equal(value.safe, 'booking created');
  assert.equal(value.email, '[REDACTED]');
  assert.equal(value.nested.message, 'contact [REDACTED_EMAIL] or [REDACTED_PHONE]');
});
