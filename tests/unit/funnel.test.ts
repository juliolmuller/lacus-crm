import { describe, expect, it } from 'vitest';

import { keyBetween, MAX_KEY_LENGTH, needsRebalance, rebalanceKeys } from '@/lib/funnel/fractional';
import {
  interactionTarget,
  noEffects,
  previewInteractionEffects,
  stageEntryStatus,
  syncedStatus,
} from '@/lib/funnel/status-sync';
import { type ContactStatus } from '@/lib/leads/labels';

describe('fractional keys', () => {
  it('generates keys in strict order between neighbors', () => {
    const a = keyBetween(null, null)!;
    const c = keyBetween(a, null)!;
    const b = keyBetween(a, c)!;

    expect(a < b && b < c).toBe(true);
    expect(keyBetween(null, a)! < a).toBe(true);
  });

  it('invalid order (equal or inverted) returns null to rebalance', () => {
    const a = keyBetween(null, null)!;

    expect(keyBetween(a, a)).toBeNull();
    expect(keyBetween('a5', 'a1')).toBeNull();
  });

  it('inserting always at the same point fattens the key up to the limit; rebalancing shortens it and keeps the order', () => {
    const first = keyBetween(null, null)!;
    let hi = keyBetween(first, null)!;
    let key = first;
    for (let i = 0; i < 5000 && !needsRebalance(key); i++) {
      key = keyBetween(first, hi)!;
      hi = key;
    }
    expect(key.length).toBeGreaterThan(MAX_KEY_LENGTH);

    const keys = rebalanceKeys(5);

    expect(keys).toHaveLength(5);
    expect([...keys].sort()).toEqual(keys);
    expect(keys.every((k) => !needsRebalance(k))).toBe(true);
  });
});

describe('stage → status sync (D3, forward only)', () => {
  it('advances, but never goes back', () => {
    expect(syncedStatus('new', 'contacted')).toBe('contacted');
    expect(syncedStatus('contacted', 'to_contact')).toBeNull();
    expect(syncedStatus('replied', 'contacted')).toBeNull();
    expect(syncedStatus('no_response', 'replied')).toBe('replied');
    expect(syncedStatus('contacted', 'contacted')).toBeNull();
  });
  it('lost, client and discarded always apply', () => {
    expect(syncedStatus('new', 'client')).toBe('client');
    expect(syncedStatus('negotiating', 'lost')).toBe('lost');
    expect(syncedStatus('client', 'lost')).toBe('lost');
  });
  it('a lost/discarded lead is not revived by an open stage, except when reopening (force)', () => {
    expect(syncedStatus('lost', 'contacted')).toBeNull();
    expect(syncedStatus('lost', 'contacted', true)).toBe('contacted');
    expect(syncedStatus('new', null)).toBeNull();
  });
});

describe('previewInteractionEffects', () => {
  const stage = (id: number, sort: number, leadStatus: ContactStatus | null) => ({
    id,
    sort,
    leadStatus,
  });
  const contacted = stage(3, 3, 'contacted');
  const talking = stage(4, 4, 'replied');
  const deal = (stageId: number, sort: number) => ({ id: 'd1', stageId, sort });

  it('outbound with the deal at "A abordar": moves it and takes the lead to Approached', () => {
    expect(
      previewInteractionEffects({
        type: 'whatsapp',
        direction: 'outbound',
        leadStatus: 'to_contact',
        openDeal: deal(2, 2),
        target: contacted,
      }),
    ).toEqual({
      deal: { dealId: 'd1', fromStageId: 2, toStageId: 3 },
      leadStatus: { from: 'to_contact', to: 'contacted' },
    });
  });

  it('inbound with the deal at Approached: moves it and takes the lead to Responded', () => {
    expect(
      previewInteractionEffects({
        type: 'whatsapp',
        direction: 'inbound',
        leadStatus: 'contacted',
        openDeal: deal(3, 3),
        target: talking,
      }),
    ).toEqual({
      deal: { dealId: 'd1', fromStageId: 3, toStageId: 4 },
      leadStatus: { from: 'contacted', to: 'replied' },
    });
  });

  it('deal already beyond the target: does not move, but proposes the status', () => {
    expect(
      previewInteractionEffects({
        type: 'whatsapp',
        direction: 'inbound',
        leadStatus: 'contacted',
        openDeal: deal(5, 5),
        target: talking,
      }),
    ).toEqual({ deal: null, leadStatus: { from: 'contacted', to: 'replied' } });
  });

  it('without an open deal: only the status', () => {
    expect(
      previewInteractionEffects({
        type: 'call',
        direction: 'outbound',
        leadStatus: 'new',
        openDeal: null,
        target: contacted,
      }),
    ).toEqual({ deal: null, leadStatus: { from: 'new', to: 'contacted' } });
  });

  it('note, system and internal have no effects', () => {
    const base = { leadStatus: 'new', openDeal: deal(1, 1), target: contacted } as const;

    expect(previewInteractionEffects({ ...base, type: 'note', direction: 'outbound' })).toEqual(
      noEffects,
    );
    expect(previewInteractionEffects({ ...base, type: 'system', direction: 'inbound' })).toEqual(
      noEffects,
    );
    expect(previewInteractionEffects({ ...base, type: 'whatsapp', direction: 'internal' })).toEqual(
      noEffects,
    );
  });

  it('equal or further ahead status does not change; lost and discarded are not revived', () => {
    for (const s of ['replied', 'lost', 'discarded'] as const)
      expect(
        previewInteractionEffects({
          type: 'whatsapp',
          direction: 'outbound',
          leadStatus: s,
          openDeal: null,
          target: contacted,
        }).leadStatus,
      ).toBeNull();
  });
});

describe('interactionTarget', () => {
  it('maps the direction to stage and status (D3)', () => {
    expect(interactionTarget('whatsapp', 'outbound')).toEqual({
      stageKey: 'contacted',
      status: 'contacted',
    });
    expect(interactionTarget('email', 'inbound')).toEqual({
      stageKey: 'talking',
      status: 'replied',
    });
    expect(interactionTarget('note', 'outbound')).toBeNull();
    expect(interactionTarget('system', 'inbound')).toBeNull();
    expect(interactionTarget('call', 'internal')).toBeNull();
  });
});

describe('stageEntryStatus', () => {
  const diagnose = { key: 'to_diagnose', leadStatus: 'to_contact' } as const;

  it('"A diagnosticar" sets no status, except when reopening', () => {
    expect(stageEntryStatus(diagnose)).toBeNull();
    expect(stageEntryStatus(diagnose, true)).toBe('to_contact');
  });

  it('other stages keep their mapping', () => {
    const contacted = { key: 'contacted', leadStatus: 'contacted' } as const;

    expect(stageEntryStatus(contacted)).toBe('contacted');
    expect(stageEntryStatus(contacted, true)).toBe('contacted');
    expect(stageEntryStatus({ key: 'x', leadStatus: null })).toBeNull();
  });
});
