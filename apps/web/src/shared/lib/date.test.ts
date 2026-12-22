import { describe, expect, it } from 'vitest';
import { formatInstitutionDate, formatRelativeDate } from './date';

describe('date helper', () => {
  it('formats dates in the institution timezone and handles invalid dates', () => {
    const formatted = formatInstitutionDate('2026-09-01T03:30:00.000Z', 'yyyy-MM-dd HH:mm', 'Asia/Kolkata');
    expect(formatted).toBe('2026-09-01 09:00');
    expect(formatInstitutionDate('invalid-date')).toBe('Not available');
    expect(formatRelativeDate('invalid-date')).toBe('Not available');
  });
});
