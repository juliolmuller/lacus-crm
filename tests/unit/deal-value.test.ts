import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { createDealOp, updateDealOp } from '@/lib/api/ops';
import { dealValueInput, toDealValue } from '@/lib/validation/deal-value';

describe('dealValueInput', () => {
  it.each([1500, 0, 1500.5, '1500', '1500.5', '1500.50', '9999999999.99', null])(
    'accepts %j',
    (v) => {
      expect(dealValueInput.safeParse(v).success).toBe(true);
    },
  );

  it.each([
    -1,
    '-1',
    '1.500,00',
    '1500,00',
    '1,500.00',
    '1500.123',
    1500.123,
    '12345678901',
    '',
    ' 1500',
    '1e3',
    1e21,
    Infinity,
    NaN,
    true,
  ])('rejects %j', (v) => {
    expect(dealValueInput.safeParse(v).success).toBe(false);
  });
});

describe('toDealValue', () => {
  it('normalizes to a 2-decimal string or null', () => {
    expect(toDealValue(1500)).toBe('1500.00');
    expect(toDealValue('1500.5')).toBe('1500.50');
    expect(toDealValue(null)).toBeNull();
  });
});

describe('deal tool input schemas', () => {
  it('still produce JSON Schema', () => {
    expect(() => z.toJSONSchema(updateDealOp.input, { io: 'input' })).not.toThrow();
    expect(() => z.toJSONSchema(createDealOp.input, { io: 'input' })).not.toThrow();
  });
});
