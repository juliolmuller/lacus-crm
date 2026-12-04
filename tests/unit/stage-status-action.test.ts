import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireOwner = vi.fn();
const applyStageLeadStatus = vi.fn();
const rememberStageLeadStatusMode = vi.fn();
const moveDeal = vi.fn();
const getStatusAutomation = vi.fn();
const tx = {};
const db = { transaction: vi.fn(async (fn: (t: unknown) => unknown) => fn(tx)) };

vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth/dal', () => ({ requireOwner }));
vi.mock('@/lib/db', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  getDb: () => db,
}));
vi.mock('@/lib/google/context', () => ({ syncAfterResponse: vi.fn() }));
vi.mock('@/lib/services/deal-snooze', () => ({}));
vi.mock('@/lib/services/deals', () => ({ applyStageLeadStatus, moveDeal }));
vi.mock('@/lib/services/interactions', () => ({}));
vi.mock('@/lib/services/status-automation', () => ({
  applies: (m: string) => m === 'auto',
  getStatusAutomation,
  rememberStageLeadStatusMode,
}));

const { applyStageLeadStatusAction, moveDealAction } = await import('@/app/(app)/funnel/actions');

const dealId = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const change = { from: 'to_contact', to: 'replied' };
const move = { dealId, stageId: 4, prevId: null, nextId: null };

const moved = (proposed: unknown, applied: unknown) => ({
  reminderIds: [],
  leadStatus: { proposed, applied },
});

describe('moveDealAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireOwner.mockResolvedValue(undefined);
  });

  it.each([
    ['ask', moved(change, null), change],
    ['ask', moved(null, null), null],
    ['auto', moved(change, change), null],
    ['off', moved(change, null), null],
    ['ask', moved(change, change), null],
  ])('modo %s devolve o status a perguntar só quando cabe', async (mode, result, expected) => {
    getStatusAutomation.mockResolvedValue({ stageLeadStatus: mode });
    moveDeal.mockResolvedValue(result);

    expect(await moveDealAction(move)).toEqual({ ok: true, reminders: 0, leadStatus: expected });
    expect(moveDeal).toHaveBeenCalledWith(db, { ...move, syncLeadStatus: mode === 'auto' });
  });
});

describe('applyStageLeadStatusAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireOwner.mockResolvedValue(undefined);
    applyStageLeadStatus.mockResolvedValue(change);
  });

  it('rejects invalid data without writing anything', async () => {
    const r = await applyStageLeadStatusAction({ dealId: 'x', stageId: 1 });

    expect(r).toEqual({ ok: false, error: 'Dados inválidos' });
    expect(applyStageLeadStatus).not.toHaveBeenCalled();
    expect(rememberStageLeadStatusMode).not.toHaveBeenCalled();
  });

  it('checks the owner before anything else', async () => {
    requireOwner.mockRejectedValue(new Error('unauthorized'));
    await expect(applyStageLeadStatusAction({})).rejects.toThrow('unauthorized');
  });

  it('applies and records the mode in the same transaction', async () => {
    const r = await applyStageLeadStatusAction({
      dealId,
      stageId: 4,
      decision: { apply: true, remember: true },
    });

    expect(r).toEqual({ ok: true, changed: true });
    expect(applyStageLeadStatus).toHaveBeenCalledWith(tx, { dealId, stageId: 4 });
    expect(rememberStageLeadStatusMode).toHaveBeenCalledWith(tx, true);
  });

  it('only records the mode when it does not apply', async () => {
    const r = await applyStageLeadStatusAction({
      dealId,
      stageId: 4,
      decision: { apply: false, remember: true },
    });

    expect(r).toEqual({ ok: true, changed: false });
    expect(applyStageLeadStatus).not.toHaveBeenCalled();
    expect(rememberStageLeadStatusMode).toHaveBeenCalledWith(tx, false);
  });
});
