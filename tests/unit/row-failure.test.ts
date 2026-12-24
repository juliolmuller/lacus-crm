import { describe, expect, it, vi } from 'vitest';

import { catalogs } from '@/lib/i18n/messages';
import { leadFieldName, RowError } from '@/lib/leads/row-error';

vi.mock('server-only', () => ({}));

const { rowFailure } = await import('@/lib/services/import');
const { LeadError } = await import('@/lib/services/leads');

describe('rowFailure', () => {
  it('gives the interface the key of a rule error, and keeps the text for the API', () => {
    const e = new LeadError('NOT_FOUND', 'leadNotFound');

    expect(rowFailure(e)).toEqual({ reason: e.message, errorKey: 'leadNotFound' });
    expect(catalogs.en.errors.leadNotFound).not.toBe(e.message);
  });

  it('gives the issue of a row error', () => {
    const e = new RowError('invalidNumber', 'x');

    expect(rowFailure(e)).toEqual({ reason: e.message, issues: [e.issue] });
  });

  it('leaves an unexpected error with its text only', () => {
    expect(rowFailure(new Error('boom'))).toEqual({ reason: 'boom' });
  });
});

describe('leadFieldName', () => {
  it('names the changed columns of an import, the ids included', () => {
    const names = ['name', 'nicheId', 'regionId', 'cnpjOpenedAt', 'priority', 'sessionUrl'].map(
      (k) => leadFieldName(catalogs.en, k),
    );

    expect(names).toEqual([
      'Business name',
      'Niche',
      'City / neighborhood',
      'Opening date (CNPJ)',
      'Priority',
      'Session link',
    ]);
  });

  it('keeps a key without a name', () => {
    expect(leadFieldName(catalogs.en, 'toString')).toBe('toString');
  });
});
