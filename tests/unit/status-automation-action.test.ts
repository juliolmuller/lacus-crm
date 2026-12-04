import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireOwner = vi.fn();
const onConflictDoUpdate = vi.fn().mockResolvedValue(undefined);
const values = vi.fn(() => ({ onConflictDoUpdate }));
const insert = vi.fn(() => ({ values }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth/dal', () => ({ requireOwner }));
vi.mock('@/lib/db', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  getDb: () => ({ insert }),
}));
vi.mock('@/lib/env', () => ({ getEnv: () => ({}) }));
vi.mock('@/lib/google/context', () => ({}));
vi.mock('@/lib/google/oauth', () => ({}));
vi.mock('@/lib/services/calendar-sync', () => ({}));

const { saveStatusAutomationAction } = await import('@/app/(app)/settings/actions');

const valid = {
  interactionOutbound: 'auto',
  interactionInbound: 'off',
  stageLeadStatus: 'ask',
};

describe('saveStatusAutomationAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireOwner.mockResolvedValue(undefined);
  });

  it('writes a valid payload after checking the owner', async () => {
    expect(await saveStatusAutomationAction(valid)).toEqual({ ok: true });
    expect(requireOwner).toHaveBeenCalledTimes(1);
    expect(values).toHaveBeenCalledWith({ key: 'status_automation', value: valid });
  });

  it.each([
    ['modo desconhecido', { ...valid, interactionOutbound: 'sempre' }],
    ['chave ausente', { interactionOutbound: 'auto', interactionInbound: 'off' }],
    ['null', null],
    ['string', 'auto'],
  ])('rejeita %s sem gravar nada', async (_name, input) => {
    const r = await saveStatusAutomationAction(input);

    expect(r.ok).toBe(false);
    expect(insert).not.toHaveBeenCalled();
  });

  it('does not write when the owner is not authenticated', async () => {
    requireOwner.mockRejectedValue(new Error('unauthorized'));
    await expect(saveStatusAutomationAction(valid)).rejects.toThrow('unauthorized');
    expect(insert).not.toHaveBeenCalled();
  });
});
