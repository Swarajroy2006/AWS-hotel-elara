import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDateDDMMYYYY, formatDateTextDDMMYYYY } from '../src/utils/dates.js';

test('formats valid ISO calendar dates as DD/MM/YYYY', () => {
  assert.equal(formatDateDDMMYYYY('2026-12-10'), '10/12/2026');
  assert.equal(formatDateDDMMYYYY('2027-01-05'), '05/01/2027');
});

test('does not reinterpret invalid or non-ISO values', () => {
  assert.equal(formatDateDDMMYYYY('2026-02-31'), '2026-02-31');
  assert.equal(formatDateDDMMYYYY('10/12/2026'), '10/12/2026');
});

test('formats dates embedded in cancellation policy text', () => {
  assert.equal(
    formatDateTextDDMMYYYY('Free cancellation until 2026-12-19 00:00 UTC.'),
    'Free cancellation until 19/12/2026 00:00 UTC.'
  );
});
