import { describe, expect, it } from 'vitest';

import {
  addDays,
  addOneYear,
  dealSnoozePresetDate,
  dealSnoozePresets,
  dealSnoozeUntil,
  isDealActive,
  validateSnoozeUntil,
} from '@/lib/funnel/deal-snooze';

const TODAY = '2027-03-10';

describe('isDealActive', () => {
  it('without snooze, a past date and today are active; tomorrow is not', () => {
    expect(isDealActive(null, TODAY)).toBe(true);
    expect(isDealActive('2027-03-01', TODAY)).toBe(true);
    expect(isDealActive(TODAY, TODAY)).toBe(true);
    expect(isDealActive('2027-03-11', TODAY)).toBe(false);
  });
});

describe('addOneYear', () => {
  it('02/29 becomes 02/28 of the next year', () => {
    expect(addOneYear('2028-02-29')).toBe('2029-02-28');
    expect(addOneYear(TODAY)).toBe('2028-03-10');
  });
});

describe('validateSnoozeUntil / dealSnoozeUntil', () => {
  it('rejects today and yesterday; accepts tomorrow', () => {
    expect(validateSnoozeUntil(TODAY, TODAY)).toBe(
      'A data de retomada precisa ser depois de hoje.',
    );
    expect(validateSnoozeUntil('2027-03-09', TODAY)).toBe(
      'A data de retomada precisa ser depois de hoje.',
    );
    expect(validateSnoozeUntil('2027-03-11', TODAY)).toBeNull();
  });

  it('one-year limit', () => {
    expect(validateSnoozeUntil('2028-03-10', TODAY)).toBeNull();
    expect(validateSnoozeUntil('2028-03-11', TODAY)).toBe(
      'A data de retomada pode ser no máximo daqui a um ano.',
    );
    expect(validateSnoozeUntil('2029-02-28', '2028-02-29')).toBeNull();
    expect(validateSnoozeUntil('2029-03-01', '2028-02-29')).not.toBeNull();
  });

  it('rejects the format and impossible dates', () => {
    for (const v of ['12/02/2027', '2027-2-1', '2027-02-30'])
      expect(validateSnoozeUntil(v, TODAY)).toBe('Data inválida.');
  });

  it('an empty value asks for the date', () => {
    expect(validateSnoozeUntil('', TODAY)).toBe('Informe a data de retomada.');
  });

  it('the zod schema uses the same rules', () => {
    const schema = dealSnoozeUntil(TODAY);

    expect(schema.safeParse('2027-04-01').success).toBe(true);
    expect(schema.safeParse('2027-02-30').success).toBe(false);
    expect(schema.safeParse(20270401).success).toBe(false);

    const r = schema.safeParse(TODAY);

    expect(!r.success && r.error.issues[0]?.message).toBe(
      'A data de retomada precisa ser depois de hoje.',
    );
  });
});

describe('quick choices', () => {
  it('addDays crosses month and year boundaries', () => {
    expect(addDays('2026-01-28', 5)).toBe('2026-02-02');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('1 week crosses month and year ends', () => {
    expect(dealSnoozePresetDate('1w', '2026-12-28')).toBe('2027-01-04');
    expect(dealSnoozePresetDate('1w', '2026-03-10')).toBe('2026-03-17');
  });

  it('months clamp to the last day of the target month', () => {
    expect(dealSnoozePresetDate('1m', '2026-01-31')).toBe('2026-02-28');
    expect(dealSnoozePresetDate('3m', '2026-11-30')).toBe('2027-02-28');
    expect(dealSnoozePresetDate('1m', '2026-03-10')).toBe('2026-04-10');
  });

  it('every preset is a valid resume date', () => {
    for (const today of ['2026-01-31', '2026-11-30', '2028-02-29', '2026-12-31'])
      for (const p of dealSnoozePresets)
        expect(validateSnoozeUntil(dealSnoozePresetDate(p, today), today)).toBeNull();
  });
});
