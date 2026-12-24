import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { catalogs } from '@/lib/i18n/messages';
import { firstIssueMessage } from '@/lib/i18n/zod';

const pt = catalogs['pt-BR'];
const { en } = catalogs;

const fail = (schema: z.ZodType, v: unknown): z.ZodError => {
  const r = schema.safeParse(v);

  if (r.success) throw new Error('expected a validation error');

  return r.error;
};

describe('firstIssueMessage', () => {
  const schema = z.object({ steps: z.array(z.object({ title: z.string().min(2).max(3) })) });

  it('uses the override of the path; array indexes match "*"', () => {
    const e = fail(schema, { steps: [{ title: 'ok' }, { title: '' }] });

    expect(firstIssueMessage(e, en, { 'steps.*.title': 'Name it' })).toBe('Name it');
  });

  it('prefers the override of the path and code', () => {
    const o = { 'steps.*.title': 'any', 'steps.*.title:too_big': 'big' };

    expect(firstIssueMessage(fail(schema, { steps: [{ title: 'long' }] }), en, o)).toBe('big');
    expect(firstIssueMessage(fail(schema, { steps: [{ title: '' }] }), en, o)).toBe('any');
  });

  it("falls back to a generic message by code, never to Zod's own English text", () => {
    const small = fail(schema, { steps: [{ title: '' }] });
    const big = fail(schema, { steps: [{ title: 'long' }] });

    expect(firstIssueMessage(small, pt)).toBe(pt.validation.tooSmall);
    expect(firstIssueMessage(big, en)).toBe(en.validation.tooBig);
  });

  it('translates a custom issue that carries an error key', () => {
    const custom = z
      .string()
      .superRefine((_, ctx) =>
        ctx.addIssue({ code: 'custom', message: 'x', params: { key: 'invalidDate' } }),
      );

    expect(firstIssueMessage(fail(custom, 'a'), en)).toBe(en.errors.invalidDate);
  });

  it('any other code gives the generic invalid message', () => {
    expect(firstIssueMessage(fail(z.enum(['a']), 'b'), pt)).toBe('Dados inválidos');
  });
});
