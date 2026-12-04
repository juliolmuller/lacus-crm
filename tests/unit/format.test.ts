import { describe, expect, it } from 'vitest';

import { currentYear, formatResumeDate } from '@/lib/format';

describe('formatResumeDate', () => {
  it('omits the year only when it is the current one', () => {
    expect(formatResumeDate('2027-02-15', '2026-12-03')).toBe('15/02/2027');
    expect(formatResumeDate('2026-12-20', '2026-12-03')).toBe('20/12');
  });
});

describe('currentYear', () => {
  it('uses the America/Sao_Paulo time zone at the turn of the year', () => {
    expect(currentYear(new Date('2027-01-01T02:00:00Z'))).toBe(2026); // 31/12 23:00 in Brasília
    expect(currentYear(new Date('2027-01-01T03:00:00Z'))).toBe(2027);
  });
});
