import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';

import { type Db } from '@/lib/db';
import {
  applyStageLeadStatus,
  createDeal,
  loseDeal,
  moveDeal,
  winDeal,
} from '@/lib/services/deals';
import { saveSetting } from '@/lib/services/followup-settings';
import { logInteraction, previewInteraction } from '@/lib/services/interactions';
import { completeReminder, createReminder } from '@/lib/services/reminders';
import {
  applies,
  getStatusAutomation,
  interactionEffectsFor,
  interactionPrompt,
  rememberInteractionMode,
  rememberStageLeadStatusMode,
} from '@/lib/services/status-automation';

import { inTx, schema } from './db';

const { leads, niches, regions, dealStages, deals, dealStageHistory } = schema;

const D2 = [
  ['to_diagnose', 'A diagnosticar', 1, 'to_contact'],
  ['to_contact', 'A abordar', 2, 'to_contact'],
  ['contacted', 'Abordado', 3, 'contacted'],
  ['talking', 'Em conversa', 4, 'replied'],
  ['negotiating', 'Em negociação', 5, 'negotiating'],
  ['won', 'Ganho', 6, 'client'],
  ['lost', 'Perdido', 7, 'lost'],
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
  const stage = async (key: string) =>
    (await tx.select().from(dealStages).where(eq(dealStages.key, key)))[0]!;
  const lead = async () => (await tx.select().from(leads).where(eq(leads.id, l!.id)))[0]!;
  const deal = async (id: string) => (await tx.select().from(deals).where(eq(deals.id, id)))[0]!;

  return { leadId: l!.id, stage, lead, deal };
}

const msg = (leadId: string, direction: 'inbound' | 'outbound') =>
  ({ leadId, type: 'whatsapp', direction, summary: 'x' }) as const;

const history = (tx: Db, dealId: string) =>
  tx.select().from(dealStageHistory).where(eq(dealStageHistory.dealId, dealId));

describe('logInteraction com efeitos escolhidos', () => {
  it('sem a opção aplica tudo e applied = proposed', async () => {
    await inTx(async (tx) => {
      const { leadId, stage, lead, deal } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const { effects } = await logInteraction(tx, msg(leadId, 'outbound'));

      expect(effects.proposed.deal).not.toBeNull();
      expect(effects.proposed.leadStatus).toEqual({ from: 'to_contact', to: 'contacted' });
      expect(effects.applied).toEqual(effects.proposed);
      expect((await lead()).contactStatus).toBe('contacted');
      expect((await deal(d.id)).stageId).toBe((await stage('contacted')).id);
    });
  });

  it('outbound com tudo desligado: só interação, último contato e canal', async () => {
    await inTx(async (tx) => {
      const { leadId, stage, lead, deal } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const before = (await history(tx, d.id)).length;
      const { effects } = await logInteraction(tx, msg(leadId, 'outbound'), {
        effects: { advanceDeal: false, syncStatus: false },
      });
      const l = await lead();

      expect(l).toMatchObject({ contactStatus: 'to_contact', channel: 'WhatsApp' });
      expect(l.lastContactAt).not.toBeNull();
      expect((await deal(d.id)).stageId).toBe((await stage('to_diagnose')).id);
      expect(await history(tx, d.id)).toHaveLength(before);
      expect(effects.applied).toEqual({ deal: null, leadStatus: null });
      expect(effects.proposed.deal).not.toBeNull();
      expect(effects.proposed.leadStatus).not.toBeNull();
    });
  });

  it('inbound com tudo desligado: nada se move', async () => {
    await inTx(async (tx) => {
      const { leadId, stage, lead, deal } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const { effects } = await logInteraction(tx, msg(leadId, 'inbound'), {
        effects: { advanceDeal: false, syncStatus: false },
      });

      expect((await lead()).contactStatus).toBe('to_contact');
      expect((await deal(d.id)).stageId).toBe((await stage('to_diagnose')).id);
      expect(effects.applied).toEqual({ deal: null, leadStatus: null });
      expect(effects.proposed.leadStatus).toEqual({ from: 'to_contact', to: 'replied' });
    });
  });

  it('só mover a negociação não aplica o status da etapa', async () => {
    await inTx(async (tx) => {
      const { leadId, stage, lead, deal } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const { effects } = await logInteraction(tx, msg(leadId, 'outbound'), {
        effects: { advanceDeal: true, syncStatus: false },
      });

      expect((await deal(d.id)).stageId).toBe((await stage('contacted')).id);
      expect((await history(tx, d.id)).at(-1)).toMatchObject({ source: 'rule' });
      expect((await lead()).contactStatus).toBe('to_contact');
      expect(effects.applied.deal).not.toBeNull();
      expect(effects.applied.leadStatus).toBeNull();
    });
  });

  it('só o status: muda o lead e deixa a negociação onde está', async () => {
    await inTx(async (tx) => {
      const { leadId, stage, lead, deal } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const { effects } = await logInteraction(tx, msg(leadId, 'inbound'), {
        effects: { advanceDeal: false, syncStatus: true },
      });

      expect((await lead()).contactStatus).toBe('replied');
      expect((await deal(d.id)).stageId).toBe((await stage('to_diagnose')).id);
      expect(effects.applied.deal).toBeNull();
      expect(effects.applied.leadStatus).toEqual({ from: 'to_contact', to: 'replied' });
    });
  });

  it('concluir lembrete repassa os efeitos à interação registrada', async () => {
    for (const [on, status, key] of [
      [false, 'to_contact', 'to_diagnose'],
      [true, 'contacted', 'contacted'],
    ] as const)
      await inTx(async (tx) => {
        const { leadId, stage, lead, deal } = await world(tx);
        const d = await createDeal(tx, { leadId, source: 'ui' });
        const r = await createReminder(tx, { leadId, title: 'Retorno', dueAt: new Date() });

        await completeReminder(tx, r.id, {
          interaction: { type: 'whatsapp', direction: 'outbound', summary: 'x' },
          effects: { advanceDeal: on, syncStatus: on },
        });

        expect((await lead()).contactStatus).toBe(status);
        expect((await deal(d.id)).stageId).toBe((await stage(key)).id);
      });
  });

  it('opt_out segue valendo com os efeitos desligados', async () => {
    await inTx(async (tx) => {
      const { leadId, lead } = await world(tx);

      await createDeal(tx, { leadId, source: 'ui' });
      await logInteraction(
        tx,
        { ...msg(leadId, 'inbound'), outcome: 'opt_out' },
        { effects: { advanceDeal: false, syncStatus: false } },
      );
      expect((await lead()).doNotContact).toBe(true);
    });
  });
});

describe('moveDeal com syncLeadStatus', () => {
  it('false: muda a etapa, não o status; propõe e não aplica', async () => {
    await inTx(async (tx) => {
      const { leadId, stage, lead } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const r = await moveDeal(tx, {
        dealId: d.id,
        stageId: (await stage('talking')).id,
        syncLeadStatus: false,
      });

      expect(r.deal.stageId).toBe((await stage('talking')).id);
      expect((await lead()).contactStatus).toBe('to_contact');
      expect(r.leadStatus.proposed).toEqual({ from: 'to_contact', to: 'replied' });
      expect(r.leadStatus.applied).toBeNull();
    });
  });

  it('sem a opção sincroniza como antes', async () => {
    await inTx(async (tx) => {
      const { leadId, stage, lead } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const r = await moveDeal(tx, { dealId: d.id, stageId: (await stage('talking')).id });

      expect((await lead()).contactStatus).toBe('replied');
      expect(r.leadStatus.applied).toEqual(r.leadStatus.proposed);
    });
  });

  it('reabrir uma negociação encerrada força o status mesmo com false', async () => {
    for (const close of ['won', 'lost'] as const)
      await inTx(async (tx) => {
        const { leadId, stage, lead } = await world(tx);
        const d = await createDeal(tx, { leadId, source: 'ui' });

        if (close === 'won') await winDeal(tx, { dealId: d.id });
        else await loseDeal(tx, { dealId: d.id, reason: 'Timing' });

        await moveDeal(tx, {
          dealId: d.id,
          stageId: (await stage('contacted')).id,
          syncLeadStatus: false,
        });
        expect((await lead()).contactStatus).toBe('contacted');
      });
  });
});

describe('configuração status_automation', () => {
  it('sem linha no banco usa os padrões', async () => {
    await inTx(async (tx) => {
      expect(await interactionEffectsFor(tx, 'outbound')).toEqual({
        advanceDeal: false,
        syncStatus: false,
      });
      expect(await interactionEffectsFor(tx, 'inbound')).toEqual({
        advanceDeal: false,
        syncStatus: false,
      });
      expect(applies((await getStatusAutomation(tx)).stageLeadStatus)).toBe(true);
    });
  });

  it('só "auto" aplica; interna nunca', async () => {
    await inTx(async (tx) => {
      await saveSetting(tx, 'status_automation', {
        interactionOutbound: 'auto',
        interactionInbound: 'off',
        stageLeadStatus: 'ask',
      });

      expect(await interactionEffectsFor(tx, 'outbound')).toEqual({
        advanceDeal: true,
        syncStatus: true,
      });
      expect(await interactionEffectsFor(tx, 'inbound')).toEqual({
        advanceDeal: false,
        syncStatus: false,
      });
      expect(await interactionEffectsFor(tx, 'internal')).toEqual({
        advanceDeal: false,
        syncStatus: false,
      });
      expect(applies((await getStatusAutomation(tx)).stageLeadStatus)).toBe(false);
    });
  });

  it('de ponta a ponta: o modo decide o que a interação faz', async () => {
    for (const [mode, applied] of [
      ['auto', true],
      ['ask', false],
      ['off', false],
    ] as const)
      for (const direction of ['outbound', 'inbound'] as const)
        await inTx(async (tx) => {
          const { leadId, stage, lead, deal } = await world(tx);
          const d = await createDeal(tx, { leadId, source: 'ui' });

          await saveSetting(tx, 'status_automation', {
            interactionOutbound: mode,
            interactionInbound: mode,
            stageLeadStatus: 'auto',
          });
          await logInteraction(tx, msg(leadId, direction), {
            effects: await interactionEffectsFor(tx, direction),
          });

          const key = direction === 'outbound' ? 'contacted' : 'talking';
          const status = direction === 'outbound' ? 'contacted' : 'replied';

          expect((await deal(d.id)).stageId).toBe((await stage(applied ? key : 'to_diagnose')).id);
          expect((await lead()).contactStatus).toBe(applied ? status : 'to_contact');
        });
  });

  it('rejeita modo desconhecido', async () => {
    await inTx(async (tx) => {
      await expect(
        saveSetting(tx, 'status_automation', {
          interactionOutbound: 'sometimes',
          interactionInbound: 'ask',
          stageLeadStatus: 'auto',
        }),
      ).rejects.toBeInstanceOf(ZodError);
    });
  });
});

type Mode = 'ask' | 'auto' | 'off';

const setMode = (tx: Db, o: Mode, i: Mode) =>
  saveSetting(tx, 'status_automation', {
    interactionOutbound: o,
    interactionInbound: i,
    stageLeadStatus: 'auto',
  });

describe('confirmação dos efeitos (modo ask)', () => {
  it('interactionPrompt lista a etapa e o status que mudariam', async () => {
    await inTx(async (tx) => {
      const { leadId, stage } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });

      await tx
        .update(deals)
        .set({ stageId: (await stage('contacted')).id })
        .where(eq(deals.id, d.id));
      await setMode(tx, 'ask', 'ask');

      expect(
        await interactionPrompt(tx, { leadId, type: 'whatsapp', direction: 'inbound' }),
      ).toEqual({
        deal: { from: 'Abordado', to: 'Em conversa' },
        leadStatus: { from: 'to_contact', to: 'replied' },
      });
    });
  });

  it('interactionPrompt é null sem mudança ou fora do modo ask', async () => {
    await inTx(async (tx) => {
      const { leadId, stage } = await world(tx);
      const d = await createDeal(tx, { leadId, source: 'ui' });
      const inbound = { leadId, type: 'whatsapp', direction: 'inbound' } as const;

      await setMode(tx, 'ask', 'ask');
      expect(await interactionPrompt(tx, { ...inbound, type: 'note' })).toBeNull();
      expect(await interactionPrompt(tx, { ...inbound, direction: 'internal' })).toBeNull();

      for (const mode of ['auto', 'off'] as const) {
        await setMode(tx, mode, mode);
        expect(await interactionPrompt(tx, inbound)).toBeNull();
      }

      await setMode(tx, 'ask', 'ask');
      await tx
        .update(deals)
        .set({ stageId: (await stage('talking')).id })
        .where(eq(deals.id, d.id));
      await tx.update(leads).set({ contactStatus: 'replied' }).where(eq(leads.id, leadId));
      expect(await interactionPrompt(tx, inbound)).toBeNull();
    });
  });

  it('a decisão vale mais que o modo configurado', async () => {
    await inTx(async (tx) => {
      await setMode(tx, 'off', 'auto');

      expect(await interactionEffectsFor(tx, 'outbound', { apply: true })).toEqual({
        advanceDeal: true,
        syncStatus: true,
      });
      expect(await interactionEffectsFor(tx, 'inbound', { apply: false })).toEqual({
        advanceDeal: false,
        syncStatus: false,
      });
      expect(await interactionEffectsFor(tx, 'internal', { apply: true })).toEqual({
        advanceDeal: false,
        syncStatus: false,
      });
    });
  });

  it('rememberInteractionMode muda só a chave da direção', async () => {
    await inTx(async (tx) => {
      await setMode(tx, 'ask', 'ask');
      await rememberInteractionMode(tx, 'inbound', true);
      expect(await getStatusAutomation(tx)).toEqual({
        interactionOutbound: 'ask',
        interactionInbound: 'auto',
        stageLeadStatus: 'auto',
      });

      await rememberInteractionMode(tx, 'outbound', false);
      expect(await getStatusAutomation(tx)).toEqual({
        interactionOutbound: 'off',
        interactionInbound: 'auto',
        stageLeadStatus: 'auto',
      });
    });
  });

  it('rememberStageLeadStatusMode muda só stageLeadStatus', async () => {
    await inTx(async (tx) => {
      await setMode(tx, 'ask', 'ask');
      await rememberStageLeadStatusMode(tx, true);
      expect(await getStatusAutomation(tx)).toEqual({
        interactionOutbound: 'ask',
        interactionInbound: 'ask',
        stageLeadStatus: 'auto',
      });

      await rememberStageLeadStatusMode(tx, false);
      expect((await getStatusAutomation(tx)).stageLeadStatus).toBe('off');
    });
  });

  describe('applyStageLeadStatus', () => {
    const setup = async (tx: Db) => {
      const w = await world(tx);
      const d = await createDeal(tx, { leadId: w.leadId, source: 'ui' });

      await moveDeal(tx, {
        dealId: d.id,
        stageId: (await w.stage('talking')).id,
        prevId: null,
        nextId: null,
        syncLeadStatus: false,
      });

      return { ...w, d };
    };

    it('aplica o status da etapa atual', async () => {
      await inTx(async (tx) => {
        const { stage, lead, d } = await setup(tx);

        expect(
          await applyStageLeadStatus(tx, { dealId: d.id, stageId: (await stage('talking')).id }),
        ).toEqual({ from: 'to_contact', to: 'replied' });
        expect((await lead()).contactStatus).toBe('replied');
      });
    });

    it('não volta o status (só para frente)', async () => {
      await inTx(async (tx) => {
        const { stage, lead, d, leadId } = await setup(tx);

        await tx.update(leads).set({ contactStatus: 'negotiating' }).where(eq(leads.id, leadId));

        expect(
          await applyStageLeadStatus(tx, { dealId: d.id, stageId: (await stage('talking')).id }),
        ).toBeNull();
        expect((await lead()).contactStatus).toBe('negotiating');
      });
    });

    it('ignora quando a negociação já mudou de etapa', async () => {
      await inTx(async (tx) => {
        const { stage, lead, d } = await setup(tx);

        expect(
          await applyStageLeadStatus(tx, { dealId: d.id, stageId: (await stage('contacted')).id }),
        ).toBeNull();
        expect((await lead()).contactStatus).toBe('to_contact');
      });
    });

    it('ignora negociação encerrada', async () => {
      await inTx(async (tx) => {
        const { stage, d } = await setup(tx);

        await loseDeal(tx, { dealId: d.id, reason: 'no_budget' });

        expect(
          await applyStageLeadStatus(tx, { dealId: d.id, stageId: (await stage('talking')).id }),
        ).toBeNull();
      });
    });
  });

  it('previewInteraction não grava nada', async () => {
    await inTx(async (tx) => {
      const { leadId } = await world(tx);

      await createDeal(tx, { leadId, source: 'ui' });

      const snapshot = async () => [
        (await tx.select().from(schema.interactions)).length,
        (await tx.select().from(dealStageHistory)).length,
        (await tx.select().from(leads).where(eq(leads.id, leadId)))[0]!.contactStatus,
      ];
      const before = await snapshot();
      const fx = await previewInteraction(tx, { leadId, type: 'whatsapp', direction: 'outbound' });

      expect(fx.leadStatus).toEqual({ from: 'to_contact', to: 'contacted' });
      expect(await snapshot()).toEqual(before);
    });
  });
});
