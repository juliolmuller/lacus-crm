import { afterEach, describe, expect, it, vi } from 'vitest';
import { z, ZodError } from 'zod';

import { ApiError, toApiError } from '@/lib/api/errors';
import { dashboardSummary } from '@/lib/api/ops';
import { toolError } from '@/lib/mcp/tool-error';
import { DealError } from '@/lib/services/deals';
import { SettingError } from '@/lib/validation/settings';

const zodError = (): z.ZodError => {
  const r = z.object({ patch: z.object({ channel: z.string() }).strict() }).safeParse({
    patch: { channel: 1, nope: 1 },
  });

  if (r.success) throw new Error('esperava falha');

  return r.error;
};

describe('toApiError', () => {
  afterEach(() => vi.restoreAllMocks());

  it('SettingError becomes internal_error with the key and logs only key and issues', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const e = toApiError(new SettingError('score_thresholds', []));

    expect(e.code).toBe('internal_error');
    expect(e.status).toBe(500);
    expect(e.message).toContain('score_thresholds');
    expect(e.message).toContain('migrations');
    expect(e.details).toBeUndefined();
    expect(log).toHaveBeenCalledWith('setting error', 'score_thresholds', []);
  });

  it('ZodError stays validation_error', () => {
    const err = toApiError(new ZodError([]));

    expect(err.code).toBe('validation_error');
    expect(err.message).toBe('Invalid input');
  });

  it('ZodError becomes validation_error with compact details and path', () => {
    const err = toApiError(zodError());

    expect(err.code).toBe('validation_error');
    expect(err.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'patch.channel' })]),
    );
  });
});

describe('toApiError: DealError', () => {
  it('maps INVALID_DATE to validation_error and NOT_OPEN to conflict', () => {
    expect(toApiError(new DealError('INVALID_DATE', 'invalidDate')).code).toBe('validation_error');
    expect(toApiError(new DealError('NOT_OPEN', 'onlyOpenDealsSnooze')).code).toBe('conflict');
  });
});

describe('toolError', () => {
  it('validation_error: text with the issues and structuredContent.error.details', () => {
    const r = toolError(toApiError(zodError()));

    expect(r.isError).toBe(true);
    expect(r.content[0]?.text.startsWith('validation_error: Invalid input\n')).toBe(true);
    expect(r.content[0]?.text).toContain('patch.channel');
    expect(r.structuredContent.error.code).toBe('validation_error');
    expect(r.structuredContent.error.details).toBeDefined();
  });

  it('other codes carry no details', () => {
    const r = toolError(new ApiError('internal_error', 'Internal error', { segredo: 1 }));

    expect(r.content[0]?.text).toBe('internal_error: Internal error');
    expect(r.structuredContent.error).toEqual({
      code: 'internal_error',
      message: 'Internal error',
    });
  });
});

describe('crm_dashboard_summary: entrada', () => {
  it('defaults to 30 and accepts 7, 30, 90, "all" and numbers as text', () => {
    expect(dashboardSummary.input.parse({})).toEqual({
      period: 30,
      include_snoozed: false,
    });

    for (const period of [7, 30, 90, 'all', '7', '30', '90']) {
      expect(() => dashboardSummary.input.parse({ period })).not.toThrow();
    }
  });

  it('rejects periods outside the list', () => {
    expect(() => dashboardSummary.input.parse({ period: 15 })).toThrow();
    expect(() => dashboardSummary.input.parse({ period: '15' })).toThrow();
  });
});
