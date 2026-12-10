import { describe, expect, it } from 'vitest';
import {
  addDaysToISODate,
  ddmmyyyyToISO,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  formatDateTextDDMMYYYY,
  isValidCalendarDate,
  isoToDDMMYYYY,
  parseDDMMYYYY,
  parseDateDDMMYYYY,
} from './formatters.js';

describe('Hotel Elara DD/MM/YYYY date utilities', () => {
  it('parses day-first dates to ISO without changing the calendar day', () => {
    expect(parseDateDDMMYYYY('10/12/2026')).toBe('2026-12-10');
    expect(parseDateDDMMYYYY('05/01/2027')).toBe('2027-01-05');
    expect(parseDDMMYYYY('10/12/2026')).toBe('2026-12-10');
    expect(ddmmyyyyToISO('10/12/2026')).toBe('2026-12-10');
  });

  it('requires two-digit day/month fields and rejects impossible calendar dates', () => {
    expect(parseDateDDMMYYYY('1/12/2026')).toBe('');
    expect(parseDateDDMMYYYY('10/2/2026')).toBe('');
    expect(parseDateDDMMYYYY('31/02/2026')).toBe('');
    expect(parseDateDDMMYYYY('29/02/2025')).toBe('');
  });

  it('accepts leap days and formats zero-padded values', () => {
    expect(parseDateDDMMYYYY('29/02/2024')).toBe('2024-02-29');
    expect(formatDateDDMMYYYY('2027-01-05')).toBe('05/01/2027');
    expect(formatDateDDMMYYYY('2026-12-10')).toBe('10/12/2026');
    expect(isoToDDMMYYYY('2026-12-10')).toBe('10/12/2026');
    expect(isValidCalendarDate(2024, 2, 29)).toBe(true);
    expect(isValidCalendarDate(2026, 2, 29)).toBe(false);
    expect(isValidCalendarDate(2026, 2, 31)).toBe(false);
  });

  it('does not shift date-only values in timezones west of UTC', () => {
    const originalTimeZone = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      expect(formatDateDDMMYYYY('2026-12-10')).toBe('10/12/2026');
    } finally {
      if (originalTimeZone === undefined) delete process.env.TZ;
      else process.env.TZ = originalTimeZone;
    }
  });

  it('converts ISO dates embedded in policy text for guest-facing copy', () => {
    expect(formatDateTextDDMMYYYY('Free cancellation until 2026-12-19 00:00 UTC.'))
      .toBe('Free cancellation until 19/12/2026 00:00 UTC.');
  });

  it('formats ISO timestamps in the hotel timezone without locale-dependent dates', () => {
    expect(formatDateTimeDDMMYYYY('2026-12-10T10:00:00.000Z')).toMatch(/^10\/12\/2026/);
    expect(formatDateTimeDDMMYYYY('2026-12-10T10:00:00')).toBe('—');
  });

  it('adds calendar days without timezone or daylight-saving shifts', () => {
    expect(addDaysToISODate('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToISODate('2024-02-28', 1)).toBe('2024-02-29');
  });
});
