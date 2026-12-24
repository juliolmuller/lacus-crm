import { beforeEach, describe, expect, it, vi } from 'vitest';

import { spYmd } from '@/lib/followups/business-days';
import { addDays, addOneYear } from '@/lib/funnel/deal-snooze';

const requireOwner = vi.fn();
const snoozeDeal = vi.fn();
const unsnoozeDeal = vi.fn();
const syncAfterResponse = vi.fn();
const db = {};

vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth/dal', () => ({ requireOwner }));
vi.mock('@/lib/db', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  getDb: () => db,
}));
vi.mock('@/lib/google/context', () => ({ syncAfterResponse }));
vi.mock('@/lib/services/deal-snooze', () => ({ snoozeDeal, unsnoozeDeal }));
vi.mock('@/lib/services/deals', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
}));
vi.mock('@/lib/services/interactions', () => ({}));
vi.mock('@/lib/services/status-automation', () => ({}));

const { snoozeDealAction, unsnoozeDealAction } = await import('@/app/(app)/funnel/actions');
const { DealError } = await import('@/lib/services/deals');

const dealId = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const today = spYmd(new Date());
const valid = addDays(today, 7);

describe('snoozeDealAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireOwner.mockResolvedValue(undefined);
  });

  it('checks the owner first', async () => {
    requireOwner.mockRejectedValue(new Error('NEXT_REDIRECT'));

    await expect(snoozeDealAction({ dealId, until: valid })).rejects.toThrow('NEXT_REDIRECT');
    expect(snoozeDeal).not.toHaveBeenCalled();
  });

  it.each([
    ['a bad uuid', { dealId: 'x', until: valid }, null],
    ['today', { dealId, until: today }, 'A data de retomada precisa ser depois de hoje.'],
    [
      'a past date',
      { dealId, until: addDays(today, -3) },
      'A data de retomada precisa ser depois de hoje.',
    ],
    [
      'more than a year ahead',
      { dealId, until: addDays(addOneYear(today), 1) },
      'A data de retomada pode ser no máximo daqui a um ano.',
    ],
    ['an empty date', { dealId, until: '' }, 'Informe a data de retomada.'],
  ])('rejects %s without calling the service', async (_n, input, message) => {
    const r = await snoozeDealAction(input);

    expect(r.ok).toBe(false);

    if (message && !r.ok) expect(r.error).toBe(message);

    expect(snoozeDeal).not.toHaveBeenCalled();
  });

  it('postpones as the user and returns the moved count', async () => {
    snoozeDeal.mockResolvedValue({ deal: {}, remindersMoved: 2 });

    const r = await snoozeDealAction({ dealId, until: valid });

    expect(r).toEqual({ ok: true, remindersMoved: 2, until: valid });
    expect(snoozeDeal).toHaveBeenCalledWith(db, { dealId, until: valid, actor: 'user' });
    expect(syncAfterResponse).toHaveBeenCalled();
  });

  it('returns a rule error as a message', async () => {
    snoozeDeal.mockRejectedValue(new DealError('NOT_OPEN', 'onlyOpenDealsSnooze'));

    expect(await snoozeDealAction({ dealId, until: valid })).toEqual({
      ok: false,
      error: 'Só negociações abertas podem ser adiadas.',
    });
    expect(syncAfterResponse).not.toHaveBeenCalled();
  });
});

describe('unsnoozeDealAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireOwner.mockResolvedValue(undefined);
  });

  it('checks the owner', async () => {
    requireOwner.mockRejectedValue(new Error('NEXT_REDIRECT'));

    await expect(unsnoozeDealAction(dealId)).rejects.toThrow('NEXT_REDIRECT');
    expect(unsnoozeDeal).not.toHaveBeenCalled();
  });

  it('rejects an invalid id', async () => {
    expect(await unsnoozeDealAction('nope')).toEqual({ ok: false, error: 'Dados inválidos' });
    expect(unsnoozeDeal).not.toHaveBeenCalled();
  });

  it('reactivates as the user', async () => {
    unsnoozeDeal.mockResolvedValue({});

    expect(await unsnoozeDealAction(dealId)).toEqual({ ok: true });
    expect(unsnoozeDeal).toHaveBeenCalledWith(db, { dealId, actor: 'user' });
  });
});
