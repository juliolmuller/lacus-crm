import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { logInteractionOp, moveDealOp, saveDiagnosisOp } from '@/lib/api/ops';
import { routes } from '@/lib/api/rest';
import { type Db } from '@/lib/db';
import { createDeal, loseDeal } from '@/lib/services/deals';
import { saveSetting } from '@/lib/services/followup-settings';

import { inTx, schema } from './db';

vi.mock('server-only', () => ({}));

const { leads, niches, regions, dealStages, deals } = schema;

const D2 = [
  ['to_diagnose', 'A diagnosticar', 1, 'to_contact'],
  ['to_contact', 'A abordar', 2, 'to_contact'],
  ['contacted', 'Abordado', 3, 'contacted'],
  ['talking', 'Em conversa', 4, 'replied'],
  ['won', 'Ganho', 5, 'client'],
  ['lost', 'Perdido', 6, 'lost'],
] as const;

async function world(tx: Db) {
  const [niche] = await tx.insert(niches).values({ name: 'N', ticket: 'high' }).returning();
  const [region] = await tx
    .insert(regions)
    .values({ state: 'PR', city: 'Curitiba', label: 'PR - Curitiba' })
    .returning();

  await tx.insert(dealStages).values(
    D2.map(([key, name, sort, leadStatus]) => ({
      key,
      name,
      sort,
      leadStatus,
      color: key === 'won' ? 'stage-won' : key === 'lost' ? 'stage-lost' : 'stage-1',
      isWon: key === 'won',
      isLost: key === 'lost',
      defaultProbability: 10,
    })),
  );

  const [l] = await tx
    .insert(leads)
    .values({ name: 'Lead 1', nameNormalized: 'lead 1', nicheId: niche!.id, regionId: region!.id })
    .returning();
  const stageKey = async (dealId: string): Promise<string> => {
    const [r] = await tx
      .select({ key: dealStages.key })
      .from(deals)
      .innerJoin(dealStages, eq(dealStages.id, deals.stageId))
      .where(eq(deals.id, dealId));

    return r!.key;
  };
  const status = async (): Promise<string> =>
    (await tx.select().from(leads).where(eq(leads.id, l!.id)))[0]!.contactStatus;

  return { leadId: l!.id, stageKey, status };
}

const ctx = (tx: Db) => ({ db: tx, actor: 'mcp:test' });

interface Effects {
  applied: { deal: null | Record<string, unknown>; leadStatus: null | Record<string, unknown> };
  proposed: { deal: null | Record<string, unknown>; leadStatus: null | Record<string, unknown> };
}

const log = async (tx: Db, args: Record<string, unknown>): Promise<{ effects: Effects }> =>
  (await logInteractionOp.run(
    logInteractionOp.input.parse({ type: 'whatsapp', summary: 'x', ...args }) as never,
    ctx(tx),
  )) as { effects: Effects };

describe('crm_log_interaction: efeitos explícitos', () => {
  it('outbound padrão só propõe: nada se move', () =>
    inTx(async (tx) => {
      const { leadId, stageKey, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const { effects } = await log(tx, { leadId, direction: 'outbound' });

      expect(await stageKey(d.id)).toBe('to_diagnose');
      expect(await status()).toBe('to_contact');
      expect(effects.proposed.deal).toMatchObject({ dealId: d.id, toStageKey: 'contacted' });
      expect(effects.proposed.leadStatus).toEqual({ from: 'to_contact', to: 'contacted' });
      expect(effects.applied).toEqual({ deal: null, leadStatus: null });

      const [row] = await tx.select().from(leads).where(eq(leads.id, leadId));

      expect(row?.lastContactAt).not.toBeNull();
      expect(row?.channel).toBe('WhatsApp');
    }));

  it('inbound padrão propõe Em conversa / Respondeu', () =>
    inTx(async (tx) => {
      const { leadId, stageKey, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const { effects } = await log(tx, { leadId, direction: 'inbound' });

      expect(effects.proposed.deal).toMatchObject({ toStageKey: 'talking' });
      expect(effects.proposed.leadStatus).toMatchObject({ to: 'replied' });
      expect(await stageKey(d.id)).toBe('to_diagnose');
      expect(await status()).toBe('to_contact');
    }));

  it('com as duas flags aplica tudo e applied = proposed', () =>
    inTx(async (tx) => {
      const { leadId, stageKey, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const { effects } = await log(tx, {
        leadId,
        direction: 'outbound',
        advance_deal: true,
        sync_lead_status: true,
      });

      expect(effects.applied).toEqual(effects.proposed);
      expect(effects.applied.deal).toMatchObject({
        fromStageKey: 'to_diagnose',
        toStageKey: 'contacted',
      });
      expect(await stageKey(d.id)).toBe('contacted');
      expect(await status()).toBe('contacted');
    }));

  it('só advance_deal move a negociação e deixa o status', () =>
    inTx(async (tx) => {
      const { leadId, stageKey, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const { effects } = await log(tx, { leadId, direction: 'outbound', advance_deal: true });

      expect(effects.applied.deal).not.toBeNull();
      expect(effects.applied.leadStatus).toBeNull();
      expect(await stageKey(d.id)).toBe('contacted');
      expect(await status()).toBe('to_contact');
    }));

  it('só sync_lead_status muda o status e deixa a negociação', () =>
    inTx(async (tx) => {
      const { leadId, stageKey, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const { effects } = await log(tx, { leadId, direction: 'outbound', sync_lead_status: true });

      expect(effects.applied.deal).toBeNull();
      expect(effects.applied.leadStatus).toEqual({ from: 'to_contact', to: 'contacted' });
      expect(await stageKey(d.id)).toBe('to_diagnose');
      expect(await status()).toBe('contacted');
    }));

  it('ignora o status_automation configurado', () =>
    inTx(async (tx) => {
      const { leadId, stageKey, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });

      await saveSetting(tx, 'status_automation', {
        interactionOutbound: 'auto',
        interactionInbound: 'auto',
        stageLeadStatus: 'auto',
      });
      await log(tx, { leadId, direction: 'outbound' });

      expect(await stageKey(d.id)).toBe('to_diagnose');
      expect(await status()).toBe('to_contact');
    }));

  it('opt_out ainda marca "Não contatar" com os padrões', () =>
    inTx(async (tx) => {
      const { leadId, status } = await world(tx);

      await createDeal(tx, { leadId, source: 'ui' });
      await log(tx, { leadId, direction: 'inbound', outcome: 'opt_out' });

      expect(await status()).toBe('discarded');
    }));

  it('a rota REST repassa as flags', () =>
    inTx(async (tx) => {
      const { leadId, stageKey } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const route = routes.find((r) => r.path === '/leads/:id/interactions')!;
      const run = async (body: Record<string, unknown>): Promise<{ effects: Effects }> => {
        const raw = route.input!({
          params: { id: leadId },
          body: { type: 'whatsapp', direction: 'outbound', summary: 'x', ...body },
          query: new URLSearchParams(),
          req: new Request('http://localhost/api/v1/x'),
        } as never);

        return (await route.op!.run(route.op!.input.parse(raw) as never, ctx(tx))) as {
          effects: Effects;
        };
      };

      expect((await run({})).effects.applied.deal).toBeNull();
      expect(await stageKey(d.id)).toBe('to_diagnose');
      expect((await run({ advance_deal: true })).effects.applied.deal).not.toBeNull();
      expect(await stageKey(d.id)).toBe('contacted');
    }));
});

describe('crm_save_diagnosis: padrões', () => {
  const save = async (tx: Db, id: string, extra: Record<string, unknown>) =>
    (await saveDiagnosisOp.run(
      saveDiagnosisOp.input.parse({ id, patch: {}, ...extra }) as never,
      ctx(tx),
    )) as {
      dealMoved: { moved: boolean; suggested: boolean };
      leadStatus: { applied: unknown; proposed: { to: string } | null };
    };

  it('padrão só sugere', () =>
    inTx(async (tx) => {
      const { leadId, stageKey, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });

      await tx.update(leads).set({ contactStatus: 'new' }).where(eq(leads.id, leadId));

      const r = await save(tx, leadId, {});

      expect(r.dealMoved).toMatchObject({ moved: false, suggested: true });
      expect(r.leadStatus.proposed?.to).toBe('to_contact');
      expect(await stageKey(d.id)).toBe('to_diagnose');
      expect(await status()).toBe('new');
    }));

  it('só advance move a negociação e deixa o status', () =>
    inTx(async (tx) => {
      const { leadId, stageKey, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });

      await tx.update(leads).set({ contactStatus: 'new' }).where(eq(leads.id, leadId));

      const r = await save(tx, leadId, { advance: true });

      expect(r.dealMoved.moved).toBe(true);
      expect(r.leadStatus.applied).toBeNull();
      expect(r.leadStatus.proposed?.to).toBe('to_contact');
      expect(await stageKey(d.id)).toBe('to_contact');
      expect(await status()).toBe('new');
    }));

  it('advance com sync_lead_status leva o status junto', () =>
    inTx(async (tx) => {
      const { leadId, stageKey, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });

      await tx.update(leads).set({ contactStatus: 'new' }).where(eq(leads.id, leadId));

      const r = await save(tx, leadId, { advance: true, sync_lead_status: true });

      expect(r.dealMoved.moved).toBe(true);
      expect(r.leadStatus.applied).toEqual({ from: 'new', to: 'to_contact' });
      expect(await stageKey(d.id)).toBe('to_contact');
      expect(await status()).toBe('to_contact');
    }));

  it('sync_lead_status sem advance não faz nada além de sugerir', () =>
    inTx(async (tx) => {
      const { leadId, stageKey, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });

      await tx.update(leads).set({ contactStatus: 'new' }).where(eq(leads.id, leadId));

      const r = await save(tx, leadId, { sync_lead_status: true });

      expect(r.dealMoved).toMatchObject({ moved: false, suggested: true });
      expect(r.leadStatus.applied).toBeNull();
      expect(await stageKey(d.id)).toBe('to_diagnose');
      expect(await status()).toBe('new');
    }));
});

describe('crm_move_deal: sync_lead_status', () => {
  const move = async (tx: Db, args: Record<string, unknown>) =>
    (await moveDealOp.run(moveDealOp.input.parse(args) as never, ctx(tx))) as {
      leadStatus?: { applied: unknown; proposed: unknown };
    };

  it('entre etapas abertas não muda o status por padrão', () =>
    inTx(async (tx) => {
      const { leadId, stageKey, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const r = await move(tx, { dealId: d.id, stageKey: 'contacted' });

      expect(await stageKey(d.id)).toBe('contacted');
      expect(await status()).toBe('to_contact');
      expect(r.leadStatus?.proposed).toEqual({ from: 'to_contact', to: 'contacted' });
      expect(r.leadStatus?.applied).toBeNull();
    }));

  it('com sync_lead_status aplica', () =>
    inTx(async (tx) => {
      const { leadId, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const r = await move(tx, { dealId: d.id, stageKey: 'contacted', sync_lead_status: true });

      expect(await status()).toBe('contacted');
      expect(r.leadStatus?.applied).toEqual({ from: 'to_contact', to: 'contacted' });
    }));

  it('ganho e perdido sempre atualizam o status; perdido exige motivo', () =>
    inTx(async (tx) => {
      const { leadId, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });

      await expect(move(tx, { dealId: d.id, stageKey: 'lost' })).rejects.toMatchObject({
        code: 'validation_error',
      });
      await move(tx, { dealId: d.id, stageKey: 'lost', lostReason: 'Sem interesse' });
      expect(await status()).toBe('lost');
    }));

  it('ganho leva o lead a cliente', () =>
    inTx(async (tx) => {
      const { leadId, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });

      await move(tx, { dealId: d.id, stageKey: 'won' });
      expect(await status()).toBe('client');
    }));

  it('reabrir uma negociação perdida força o status mesmo com o padrão', () =>
    inTx(async (tx) => {
      const { leadId, stageKey, status } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });

      await loseDeal(tx, { dealId: d.id, reason: 'Sem interesse' });
      expect(await status()).toBe('lost');
      await move(tx, { dealId: d.id, stageKey: 'to_contact' });
      expect(await stageKey(d.id)).toBe('to_contact');
      expect(await status()).toBe('to_contact');
    }));
});

describe('esquemas das ferramentas', () => {
  it('as flags existem e valem false por padrão', () => {
    const props = (s: z.ZodType): Record<string, { default?: unknown }> =>
      (z.toJSONSchema(s, { io: 'input' }) as { properties: Record<string, { default?: unknown }> })
        .properties;

    expect(props(logInteractionOp.input).advance_deal).toMatchObject({ default: false });
    expect(props(logInteractionOp.input).sync_lead_status).toMatchObject({ default: false });
    expect(props(saveDiagnosisOp.input).advance).toMatchObject({ default: false });
    expect(props(saveDiagnosisOp.input).sync_lead_status).toMatchObject({ default: false });
    expect(props(moveDealOp.input).sync_lead_status).toMatchObject({ default: false });
  });
});
