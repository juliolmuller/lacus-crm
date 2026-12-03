import { describe, expect, it } from 'vitest';

import {
  addOneYear,
  dealSnoozeUntil,
  isDealActive,
  validateSnoozeUntil,
} from '@/lib/funnel/deal-snooze';

const TODAY = '2027-03-10';

describe('isDealActive', () => {
  it('sem adiamento, data passada e hoje são ativas; amanhã não', () => {
    expect(isDealActive(null, TODAY)).toBe(true);
    expect(isDealActive('2027-03-01', TODAY)).toBe(true);
    expect(isDealActive(TODAY, TODAY)).toBe(true);
    expect(isDealActive('2027-03-11', TODAY)).toBe(false);
  });
});

describe('addOneYear', () => {
  it('29/02 vira 28/02 do ano seguinte', () => {
    expect(addOneYear('2028-02-29')).toBe('2029-02-28');
    expect(addOneYear(TODAY)).toBe('2028-03-10');
  });
});

describe('validateSnoozeUntil / dealSnoozeUntil', () => {
  it('rejeita hoje e ontem; aceita amanhã', () => {
    expect(validateSnoozeUntil(TODAY, TODAY)).toBe(
      'A data de retomada precisa ser depois de hoje.',
    );
    expect(validateSnoozeUntil('2027-03-09', TODAY)).toBe(
      'A data de retomada precisa ser depois de hoje.',
    );
    expect(validateSnoozeUntil('2027-03-11', TODAY)).toBeNull();
  });

  it('limite de um ano', () => {
    expect(validateSnoozeUntil('2028-03-10', TODAY)).toBeNull();
    expect(validateSnoozeUntil('2028-03-11', TODAY)).toBe(
      'A data de retomada pode ser no máximo daqui a um ano.',
    );
    expect(validateSnoozeUntil('2029-02-28', '2028-02-29')).toBeNull();
    expect(validateSnoozeUntil('2029-03-01', '2028-02-29')).not.toBeNull();
  });

  it('rejeita formato e datas impossíveis', () => {
    for (const v of ['12/02/2027', '2027-2-1', '2027-02-30', ''])
      expect(validateSnoozeUntil(v, TODAY)).toBe('Data inválida.');
  });

  it('o schema zod usa as mesmas regras', () => {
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
