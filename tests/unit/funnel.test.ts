import { describe, expect, it } from 'vitest';

import { keyBetween, MAX_KEY_LENGTH, needsRebalance, rebalanceKeys } from '@/lib/funnel/fractional';
import {
  interactionTarget,
  noEffects,
  previewInteractionEffects,
  syncedStatus,
} from '@/lib/funnel/status-sync';
import { type ContactStatus } from '@/lib/leads/labels';

describe('chaves fracionárias', () => {
  it('gera chaves em ordem estrita entre vizinhos', () => {
    const a = keyBetween(null, null)!;
    const c = keyBetween(a, null)!;
    const b = keyBetween(a, c)!;

    expect(a < b && b < c).toBe(true);
    expect(keyBetween(null, a)! < a).toBe(true);
  });

  it('ordem inválida (iguais ou invertidas) devolve null para rebalancear', () => {
    const a = keyBetween(null, null)!;

    expect(keyBetween(a, a)).toBeNull();
    expect(keyBetween('a5', 'a1')).toBeNull();
  });

  it('inserir sempre no mesmo ponto engorda a chave até o limite; o rebalanceamento encurta e mantém a ordem', () => {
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

describe('sincronia etapa → status (D3, só para frente)', () => {
  it('avança, mas nunca retrocede', () => {
    expect(syncedStatus('new', 'contacted')).toBe('contacted');
    expect(syncedStatus('contacted', 'to_contact')).toBeNull();
    expect(syncedStatus('replied', 'contacted')).toBeNull();
    expect(syncedStatus('no_response', 'replied')).toBe('replied');
    expect(syncedStatus('contacted', 'contacted')).toBeNull();
  });
  it('lost, client e discarded sempre se aplicam', () => {
    expect(syncedStatus('new', 'client')).toBe('client');
    expect(syncedStatus('negotiating', 'lost')).toBe('lost');
    expect(syncedStatus('client', 'lost')).toBe('lost');
  });
  it('lead perdido/descartado não é revivido por etapa aberta, salvo ao reabrir (force)', () => {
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

  it('outbound com a negociação em A abordar: move e leva o lead a Abordado', () => {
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

  it('inbound com a negociação em Abordado: move e leva o lead a Respondeu', () => {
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

  it('negociação já além do alvo: não move, mas propõe o status', () => {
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

  it('sem negociação aberta: só o status', () => {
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

  it('nota, sistema e interna não têm efeitos', () => {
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

  it('status igual ou à frente não muda; perdido e descartado não revivem', () => {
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
  it('mapeia a direção para etapa e status (D3)', () => {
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
