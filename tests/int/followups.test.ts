import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { encrypt, type KeyRing } from '@/lib/crypto';
import { type Db } from '@/lib/db';
import { type GoogleDeps } from '@/lib/google/calendar-api';
import {
  connectGoogle,
  getConnection,
  resyncAll,
  syncOverview,
  syncReminders,
} from '@/lib/services/calendar-sync';
import { createDeal, moveDeal, winDeal } from '@/lib/services/deals';
import { logInteraction } from '@/lib/services/interactions';
import { runFollowupsJob, runResumeDealsJob } from '@/lib/services/jobs';
import { setDoNotContact } from '@/lib/services/leads';
import {
  cancelReminder,
  completeReminder,
  createReminder,
  listReminders,
  ReminderError,
  snoozeReminder,
  updateReminder,
} from '@/lib/services/reminders';
import { applyRules } from '@/lib/services/rules';

import { inTx, schema } from './db';
import { fakeGoogle, keys } from './google-fake';

const {
  leads,
  niches,
  regions,
  dealStages,
  deals,
  reminders,
  followupRules,
  jobRuns,
  googleConnections,
} = schema;

const step = (
  offsetBusinessDays: number,
  time: string,
  title: string,
  extra: object = {},
): { offsetBusinessDays: number; time: string; title: string } => ({
  offsetBusinessDays,
  time,
  title,
  ...extra,
});

async function world(tx: Db) {
  const [niche] = await tx.insert(niches).values({ name: 'N', ticket: 'high' }).returning();
  const [region] = await tx
    .insert(regions)
    .values({ state: 'PR', city: 'Curitiba', label: 'PR - Curitiba' })
    .returning();
  const D2 = [
    ['to_diagnose', 1, 'to_contact'],
    ['to_contact', 2, 'to_contact'],
    ['contacted', 3, 'contacted'],
    ['talking', 4, 'replied'],
    ['negotiating', 5, 'negotiating'],
    ['won', 6, 'client'],
    ['lost', 7, 'lost'],
  ] as const;
  const stages = await tx
    .insert(dealStages)
    .values(
      D2.map(([key, sort, leadStatus]) => ({
        key,
        name: key,
        sort,
        leadStatus,
        color: 'stage-1',
        isWon: key === 'won',
        isLost: key === 'lost',
        defaultProbability: 10,
      })),
    )
    .returning();
  const won = stages.find((s) => s.key === 'won')!;
  const both = { inboundInteraction: true, stageLeft: true };

  await tx.insert(followupRules).values([
    {
      name: 'Sem resposta',
      trigger: 'interaction_logged',
      interactionDirection: 'outbound',
      cadence: [
        step(2, '09:30', 'Follow-up 1'),
        step(5, '09:30', 'Follow-up 2'),
        step(10, '09:30', 'Follow-up 3', { suggestStatus: 'no_response' }),
      ],
      cancelOn: both,
      sort: 1,
    },
    {
      name: 'Proposta',
      trigger: 'interaction_logged',
      interactionType: 'proposal',
      cadence: [
        step(2, '10:00', 'Proposta 1'),
        step(5, '10:00', 'Proposta 2'),
        step(10, '10:00', 'Proposta 3'),
      ],
      cancelOn: both,
      sort: 2,
    },
    {
      name: 'Retomar',
      trigger: 'interaction_logged',
      interactionOutcome: 'asked_later',
      cadence: [step(20, '09:30', 'Retomar contato')],
      cancelOn: { inboundInteraction: true },
      sort: 3,
    },
    {
      name: 'Ganho',
      trigger: 'deal_stage_entered',
      stageId: won.id,
      cadence: [step(1, '09:30', 'Onboarding')],
      cancelOn: {},
      sort: 4,
    },
  ]);

  const [lead] = await tx
    .insert(leads)
    .values({
      name: 'Lead 1',
      nameNormalized: 'lead 1',
      nicheId: niche!.id,
      regionId: region!.id,
      phoneE164: '+5541999990000',
    })
    .returning();
  const rems = (leadId = lead!.id) =>
    tx.select().from(reminders).where(eq(reminders.leadId, leadId)).orderBy(reminders.dueAt);

  return { lead: lead!, rems };
}

const MON = new Date('2026-11-16T15:00:00Z'); // Monday 12:00 in São Paulo

describe('rules engine + reminders', () => {
  // `MON` is these fixtures' "now": with the real clock an interaction on it would be backdated
  // (docs/DECISIONS.md "Backdated history entries"), which collapses past cadence steps
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: MON });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('a Proposta interaction creates 3 reminders on the right business days (with a holiday in the middle)', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);

      await createDeal(tx, { leadId: lead.id, source: 'ui' });

      const { reminderIds } = await logInteraction(tx, {
        leadId: lead.id,
        type: 'proposal',
        direction: 'outbound',
        summary: 'Proposta enviada',
        occurredAt: MON,
      });

      expect(reminderIds).toHaveLength(3);

      const rs = await rems();

      expect(rs.map((r) => r.dueAt.toISOString())).toEqual([
        '2026-11-18T13:00:00.000Z',
        '2026-11-24T13:00:00.000Z', // 20/11 (Black Consciousness Day) skipped
        '2026-12-01T13:00:00.000Z',
      ]);
      expect(rs.every((r) => r.source === 'rule' && r.syncStatus === 'pending' && r.dealId)).toBe(
        true,
      );
    }));

  it('inbound cancels the pending ones; changing stage too', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);

      await logInteraction(tx, {
        leadId: lead.id,
        type: 'whatsapp',
        direction: 'outbound',
        summary: 'Oi',
        occurredAt: MON,
      });
      expect((await rems()).filter((r) => r.status === 'open')).toHaveLength(3);
      await logInteraction(tx, {
        leadId: lead.id,
        type: 'whatsapp',
        direction: 'inbound',
        summary: 'Resposta',
      });

      const after = await rems();

      expect(after.every((r) => r.status === 'canceled' && r.syncStatus === 'pending')).toBe(true);

      // stage left: proposal on a deal; moving the deal cancels
      const deal = await createDeal(tx, { leadId: lead.id, source: 'ui' });

      await logInteraction(tx, {
        leadId: lead.id,
        type: 'proposal',
        direction: 'outbound',
        summary: 'P',
        occurredAt: MON,
      });
      expect((await rems()).filter((r) => r.status === 'open')).toHaveLength(3);

      const [talking] = await tx.select().from(dealStages).where(eq(dealStages.key, 'talking'));

      await moveDeal(tx, { dealId: deal.id, stageId: talking!.id });
      expect((await rems()).filter((r) => r.status === 'open')).toHaveLength(0);
    }));

  it('reapplying the rule does not duplicate (neither with replay nor repeating the event)', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);
      const { interaction } = await logInteraction(tx, {
        leadId: lead.id,
        type: 'proposal',
        direction: 'outbound',
        summary: 'P',
        occurredAt: MON,
      });
      const ev = {
        type: 'interaction_logged',
        interactionId: interaction.id,
        leadId: lead.id,
        dealId: null,
      } as const;

      expect(await applyRules(tx, ev)).toEqual([]);
      expect(await applyRules(tx, ev, { replay: true })).toEqual([]);
      expect(await rems()).toHaveLength(3);
    }));

  it('won creates the onboarding; a "Não contatar" lead gets no reminders; import does not trigger rules', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);
      const deal = await createDeal(tx, { leadId: lead.id, source: 'ui' });

      await winDeal(tx, { dealId: deal.id });
      expect((await rems()).map((r) => r.title)).toEqual(['Onboarding']);
      await logInteraction(tx, {
        leadId: lead.id,
        type: 'whatsapp',
        direction: 'outbound',
        summary: 'x',
        createdBy: 'import',
      });
      expect(await rems()).toHaveLength(1);
      await setDoNotContact(tx, lead.id, { reason: 'pediu', optOut: true });

      const [only] = await rems();

      expect(only!.status).toBe('canceled');
    }));

  it('CRUD: postpone, edit, complete (suggests no response on the last step), cancel; all mark pending', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);

      await logInteraction(tx, {
        leadId: lead.id,
        type: 'whatsapp',
        direction: 'outbound',
        summary: 'Oi',
        occurredAt: MON,
      });

      const [f1, f2, f3] = await rems();

      await tx.update(reminders).set({ syncStatus: 'synced' }).where(eq(reminders.leadId, lead.id));

      const s = await snoozeReminder(tx, f1!.id, '1h', MON);

      expect(s.dueAt.toISOString()).toBe('2026-11-16T16:00:00.000Z');
      expect(s.snoozeCount).toBe(1);
      expect(s.syncStatus).toBe('pending');

      const tomorrow = await snoozeReminder(tx, f1!.id, 'tomorrow', MON);

      expect(tomorrow.dueAt.toISOString()).toBe('2026-11-17T12:30:00.000Z');

      const plus2 = await snoozeReminder(tx, f1!.id, 'plus2bd', MON);

      expect(plus2.dueAt.toISOString()).toBe('2026-11-18T12:30:00.000Z');

      const edited = await updateReminder(tx, f2!.id, { title: 'Novo título' });

      expect(edited.title).toBe('Novo título');

      const mid = await completeReminder(tx, f2!.id);

      expect(mid.suggestion).toBeNull();

      const last = await completeReminder(tx, f3!.id, {
        interaction: { type: 'note', direction: 'internal', summary: 'Tentei de novo' },
      });

      expect(last.suggestion).toEqual({ leadId: lead.id, status: 'no_response' });
      await expect(completeReminder(tx, f3!.id)).rejects.toMatchObject({ code: 'NOT_OPEN' });
      await cancelReminder(tx, f1!.id);
      expect((await rems()).map((r) => r.status).sort()).toEqual(['canceled', 'done', 'done']);

      const l = await listReminders(tx, 'done', MON);

      expect(l.rows).toHaveLength(2);
    }));

  it('completing a step by logging an interaction does not restart the cadence', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);

      await logInteraction(tx, {
        leadId: lead.id,
        type: 'whatsapp',
        direction: 'outbound',
        summary: 'Oi',
        occurredAt: MON,
      });

      const [f1] = await rems();
      const out = await completeReminder(tx, f1!.id, {
        interaction: {
          type: 'whatsapp',
          direction: 'outbound',
          summary: 'Follow-up 1 enviado',
          occurredAt: MON,
        },
      });

      expect(out.reminderIds).toEqual([]);

      const all = await rems();

      expect(all).toHaveLength(3);
      expect(all.map((r) => r.status).sort()).toEqual(['done', 'open', 'open']);
    }));

  it('two interactions in a row create the cadence once', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);
      const log = (occurredAt: Date) =>
        logInteraction(tx, {
          leadId: lead.id,
          type: 'whatsapp',
          direction: 'outbound',
          summary: 'Oi',
          occurredAt,
        });

      await log(MON);

      const second = await log(new Date(MON.getTime() + 3_600_000));
      const all = await rems();

      expect(second.reminderIds).toEqual([]);
      expect(all).toHaveLength(3);
      expect(all.every((r) => r.status === 'open')).toBe(true);
    }));

  it('an open manual reminder blocks the cadence', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);

      await createReminder(tx, { leadId: lead.id, title: 'Manual', dueAt: MON });

      const out = await logInteraction(tx, {
        leadId: lead.id,
        type: 'proposal',
        direction: 'outbound',
        summary: 'P',
        occurredAt: MON,
      });

      expect(out.reminderIds).toEqual([]);
      expect(await rems()).toHaveLength(1);
    }));

  it('open approach reminders (from the diagnosis) keep the cadence from duplicating them', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);

      await createReminder(tx, {
        leadId: lead.id,
        title: 'Mensagem 2',
        dueAt: new Date('2026-11-23T12:00:00Z'),
        source: 'mcp',
        message: { channel: 'whatsapp', body: 'Oi', subject: null, bcc: null },
      });

      const out = await logInteraction(tx, {
        leadId: lead.id,
        type: 'whatsapp',
        direction: 'outbound',
        summary: 'Mensagem 1 enviada',
        occurredAt: MON,
      });

      expect(out.reminderIds).toEqual([]);
      expect(await rems()).toHaveLength(1);
    }));

  it('inbound with Retomar: cancel_on first, then creates', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);

      await logInteraction(tx, {
        leadId: lead.id,
        type: 'whatsapp',
        direction: 'outbound',
        summary: 'Oi',
        occurredAt: MON,
      });

      const out = await logInteraction(tx, {
        leadId: lead.id,
        type: 'whatsapp',
        direction: 'inbound',
        outcome: 'asked_later',
        summary: 'Fala depois',
        occurredAt: MON,
      });
      const all = await rems();

      expect(out.reminderIds).toHaveLength(1);
      expect(all.filter((r) => r.status === 'canceled')).toHaveLength(3);
      expect(all.filter((r) => r.status === 'open')).toHaveLength(1);
    }));

  it('completing the last open reminder with an interaction creates the next cadence', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);
      const manual = await createReminder(tx, { leadId: lead.id, title: 'Manual', dueAt: MON });
      const out = await completeReminder(tx, manual!.id, {
        interaction: {
          type: 'proposal',
          direction: 'outbound',
          summary: 'P',
          occurredAt: MON,
        },
      });
      const all = await rems();

      expect(out.reminderIds).toHaveLength(3);
      expect(all.find((r) => r.id === manual!.id)?.status).toBe('done');
    }));

  describe('completing a reminder with an interaction (#120)', () => {
    const approach = (leadId: string, tx: Db, title = 'Mensagem 1') =>
      createReminder(tx, {
        leadId,
        title,
        dueAt: MON,
        source: 'mcp',
        message: { channel: 'whatsapp', body: 'Oi', subject: null, bcc: null },
      });
    const outbound = {
      type: 'whatsapp',
      direction: 'outbound',
      summary: 'Mensagem enviada',
      occurredAt: MON,
    } as const;
    const job = (tx: Db, executionId: string) =>
      runFollowupsJob(
        tx,
        { deps: fakeGoogle().deps, keys, appUrl: 'http://localhost:3000' },
        { executionId, now: new Date() },
      );

    it('the last approach reminder does not start the first-contact cadence, not even on replay', () =>
      inTx(async (tx) => {
        const { lead, rems } = await world(tx);
        const a = await approach(lead.id, tx);
        const out = await completeReminder(tx, a.id, { interaction: outbound });
        const all = await rems();

        expect(out.reminderIds).toEqual([]);
        expect(all).toHaveLength(1);
        expect(all[0]!.status).toBe('done');
        expect(all[0]!.completedByInteractionId).not.toBeNull();

        await job(tx, 'r-approach');
        expect(await rems()).toHaveLength(1);
      }));

    it('another open approach reminder still blocks everything (#53)', () =>
      inTx(async (tx) => {
        const { lead, rems } = await world(tx);
        const a = await approach(lead.id, tx);

        await approach(lead.id, tx, 'Mensagem 2');

        const out = await completeReminder(tx, a.id, { interaction: outbound });

        expect(out.reminderIds).toEqual([]);
        expect((await rems()).filter((r) => r.status === 'open')).toHaveLength(1);
      }));

    it('an inbound asked_later reply still cancels the cadence and creates Retomar', () =>
      inTx(async (tx) => {
        const { lead, rems } = await world(tx);

        await logInteraction(tx, { ...outbound, leadId: lead.id, summary: 'Oi' });
        expect(await rems()).toHaveLength(3);

        const a = await approach(lead.id, tx);
        const out = await completeReminder(tx, a.id, {
          interaction: {
            type: 'whatsapp',
            direction: 'inbound',
            outcome: 'asked_later',
            summary: 'Fala depois',
            occurredAt: MON,
          },
        });
        const all = await rems();

        expect(out.reminderIds).toHaveLength(1);
        expect(
          all.filter((r) => r.title.startsWith('Follow-up') && r.status === 'canceled'),
        ).toHaveLength(3);
        expect(
          all.filter((r) => r.title === 'Retomar contato' && r.status === 'open'),
        ).toHaveLength(1);
      }));

    it('a manual reminder without a message still starts the first-contact cadence', () =>
      inTx(async (tx) => {
        const { lead, rems } = await world(tx);
        const manual = await createReminder(tx, { leadId: lead.id, title: 'Manual', dueAt: MON });
        const out = await completeReminder(tx, manual.id, { interaction: outbound });
        const all = await rems();

        expect(out.reminderIds).toHaveLength(3);
        expect(all.find((r) => r.id === manual.id)?.completedByInteractionId).not.toBeNull();
      }));

    it('a completed last cadence step does not restart its cadence, including on replay', () =>
      inTx(async (tx) => {
        const { lead, rems } = await world(tx);

        await logInteraction(tx, { ...outbound, leadId: lead.id, summary: 'Oi' });

        const [f1, f2, f3] = await rems();

        await completeReminder(tx, f1!.id);
        await completeReminder(tx, f2!.id);

        const out = await completeReminder(tx, f3!.id, { interaction: outbound });

        expect(out.reminderIds).toEqual([]);
        await job(tx, 'r-step');

        const all = await rems();

        expect(all).toHaveLength(3);
        expect(all.filter((r) => r.status === 'open')).toHaveLength(0);
      }));
  });

  it('a manual reminder on a "Não contatar" lead becomes a domain error', () =>
    inTx(async (tx) => {
      const { lead } = await world(tx);

      await setDoNotContact(tx, lead.id, { reason: 'x', optOut: false });
      await expect(
        createReminder(tx, { leadId: lead.id, title: 'x', dueAt: MON }),
      ).rejects.toBeInstanceOf(ReminderError);
    }));

  it('tabs: overdue, today and upcoming', () =>
    inTx(async (tx) => {
      const { lead } = await world(tx);
      const at = (h: number): Date => new Date(MON.getTime() + h * 3_600_000);

      await createReminder(tx, { leadId: lead.id, title: 'a', dueAt: at(-2) });
      await createReminder(tx, { leadId: lead.id, title: 'b', dueAt: at(2) });
      await createReminder(tx, { leadId: lead.id, title: 'c', dueAt: at(48) });

      const t = async (tab: 'overdue' | 'today' | 'upcoming'): Promise<string[]> =>
        (await listReminders(tx, tab, MON)).rows.map((r) => r.title);

      expect(await t('overdue')).toEqual(['a']);
      expect(await t('today')).toEqual(['b']);
      expect(await t('upcoming')).toEqual(['c']);
      expect((await listReminders(tx, 'today', MON)).counts).toEqual({ overdue: 1, today: 1 });
    }));

  it('list brings the lead Claude session link (or null)', () =>
    inTx(async (tx) => {
      const { lead } = await world(tx);

      await tx
        .update(schema.leads)
        .set({ sessionUrl: 'https://claude.ai/chat/x' })
        .where(eq(schema.leads.id, lead.id));
      await createReminder(tx, { leadId: lead.id, title: 'a', dueAt: MON });

      const [row] = (await listReminders(tx, 'overdue', new Date(MON.getTime() + 3_600_000))).rows;

      expect(row?.sessionUrl).toBe('https://claude.ai/chat/x');

      await tx.update(schema.leads).set({ sessionUrl: null }).where(eq(schema.leads.id, lead.id));

      const [again] = (await listReminders(tx, 'overdue', new Date(MON.getTime() + 3_600_000)))
        .rows;

      expect(again?.sessionUrl).toBeNull();
    }));
});

describe('follow-ups job', () => {
  const ctx = (g = fakeGoogle()): { appUrl: string; deps: GoogleDeps; keys: KeyRing } => ({
    deps: g.deps,
    keys,
    appUrl: 'http://localhost:3000',
  });

  it('same run twice: the second does nothing', () =>
    inTx(async (tx) => {
      const { lead } = await world(tx);
      const first = await runFollowupsJob(tx, ctx(), { executionId: 'run-1', now: MON });
      const second = await runFollowupsJob(tx, ctx(), { executionId: 'run-1', now: MON });

      expect(first.duplicate).toBe(false);
      expect(second).toEqual({ duplicate: true });
      expect(await tx.select().from(jobRuns).where(eq(jobRuns.executionId, 'run-1'))).toHaveLength(
        1,
      );
      expect(lead.id).toBeTruthy();
    }));

  it('creates "Destravar negociação" once per stay in the stage (> 10 business days, no open reminder)', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);
      const deal = await createDeal(tx, { leadId: lead.id, source: 'ui', stageKey: 'contacted' });
      const old = new Date('2026-10-30T15:00:00Z'); // 12 business days before 17/11 (with holidays)

      await tx.update(deals).set({ stageEnteredAt: old }).where(eq(deals.id, deal.id));

      const now = new Date('2026-11-17T15:00:00Z');
      const r1 = await runFollowupsJob(tx, ctx(), { executionId: 'a', now });

      expect(r1.duplicate === false && r1.stats.stalled).toBe(1);
      expect((await rems()).map((r) => r.title)).toEqual(['Destravar negociação']);
      // complete and run again: does not recreate (same stay in the stage)
      await tx.update(reminders).set({ status: 'done' }).where(eq(reminders.leadId, lead.id));
      await runFollowupsJob(tx, ctx(), { executionId: 'b', now });
      expect(await rems()).toHaveLength(1);
      // a recent deal is not "stalled"
      await tx
        .update(deals)
        .set({ stageEnteredAt: new Date('2026-11-13T15:00:00Z') })
        .where(eq(deals.id, deal.id));
      await tx.delete(reminders).where(eq(reminders.leadId, lead.id));
      await runFollowupsJob(tx, ctx(), { executionId: 'c', now });
      expect(await rems()).toHaveLength(0);
    }));

  it('does not create "Destravar negociação" for a long-postponed deal after resume-deals', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);
      const deal = await createDeal(tx, { leadId: lead.id, source: 'ui', stageKey: 'contacted' });

      await tx
        .update(deals)
        .set({
          stageEnteredAt: new Date('2026-10-30T15:00:00Z'),
          snoozedUntil: '2026-11-17',
          snoozedAt: new Date('2026-10-31T15:00:00Z'),
        })
        .where(eq(deals.id, deal.id));
      await runResumeDealsJob(tx, { now: new Date('2026-11-17T06:00:00Z') });

      const r = await runFollowupsJob(tx, ctx(), {
        executionId: 'rs',
        now: new Date('2026-11-17T15:00:00Z'),
      });

      expect(r.duplicate === false && r.stats.stalled).toBe(0);
      expect((await rems()).map((x) => x.title)).toEqual(['Retomar negociação']);
    }));

  it('the hourly job does not clear the snooze (that is the daily resume-deals job)', () =>
    inTx(async (tx) => {
      const { lead } = await world(tx);
      const deal = await createDeal(tx, { leadId: lead.id, source: 'ui' });

      await tx
        .update(deals)
        .set({ snoozedUntil: '2026-11-17', snoozedAt: new Date('2026-11-01T15:00:00Z') })
        .where(eq(deals.id, deal.id));

      const r = await runFollowupsJob(tx, ctx(), {
        executionId: 'h1',
        now: new Date('2026-11-17T15:00:00Z'),
      });

      expect(r.duplicate === false && 'resumed' in r.stats).toBe(false);
      expect((await tx.select().from(deals).where(eq(deals.id, deal.id)))[0]).toMatchObject({
        snoozedUntil: '2026-11-17',
      });
    }));

  it('does not create "Destravar negociação" for a snoozed deal', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);
      const deal = await createDeal(tx, { leadId: lead.id, source: 'ui', stageKey: 'contacted' });

      await tx
        .update(deals)
        .set({
          stageEnteredAt: new Date('2026-10-30T15:00:00Z'),
          snoozedUntil: '2026-12-01',
          snoozedAt: new Date('2026-11-01T15:00:00Z'),
        })
        .where(eq(deals.id, deal.id));
      await tx.delete(reminders).where(eq(reminders.leadId, lead.id));

      const r = await runFollowupsJob(tx, ctx(), {
        executionId: 'sz',
        now: new Date('2026-11-17T15:00:00Z'),
      });

      expect(r.duplicate === false && r.stats.stalled).toBe(0);
      expect(await rems()).toHaveLength(0);
    }));

  it('creates "Destravar negociação" for a snoozed deal whose date arrived and was not cleared yet', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);
      const deal = await createDeal(tx, { leadId: lead.id, source: 'ui', stageKey: 'contacted' });

      await tx
        .update(deals)
        .set({
          stageEnteredAt: new Date('2026-10-30T15:00:00Z'),
          snoozedUntil: '2026-11-17',
          snoozedAt: new Date('2026-11-01T15:00:00Z'),
        })
        .where(eq(deals.id, deal.id));
      await tx.delete(reminders).where(eq(reminders.leadId, lead.id));

      // 07:00 in São Paulo on the resume day; the daily routine did not clear it (it was late)
      const r = await runFollowupsJob(tx, ctx(), {
        executionId: 'sd',
        now: new Date('2026-11-17T10:00:00Z'),
      });

      expect(r.duplicate === false && r.stats.stalled).toBe(1);
      expect((await rems()).map((x) => x.title)).toEqual(['Destravar negociação']);
    }));

  it('reapplies rules of recent events without duplicating', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);
      const now = new Date();

      await logInteraction(tx, {
        leadId: lead.id,
        type: 'proposal',
        direction: 'outbound',
        summary: 'P',
      });
      await tx.delete(reminders).where(eq(reminders.leadId, lead.id)); // simulates an engine failure
      await runFollowupsJob(tx, ctx(), { executionId: 'r1', now });
      expect(await rems()).toHaveLength(3);
      await runFollowupsJob(tx, ctx(), { executionId: 'r2', now });
      expect(await rems()).toHaveLength(3);
    }));

  it('replay does not create with an open reminder', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);

      await createReminder(tx, { leadId: lead.id, title: 'Manual', dueAt: MON });
      await logInteraction(tx, {
        leadId: lead.id,
        type: 'proposal',
        direction: 'outbound',
        summary: 'P',
      });
      await runFollowupsJob(tx, ctx(), { executionId: 'r-guard', now: new Date() });
      expect(await rems()).toHaveLength(1);
    }));
});

describe('Google Calendar sync (mock)', () => {
  const setup = async (tx: Db, g = fakeGoogle()) => {
    const { lead, rems } = await world(tx);
    const sc = { deps: g.deps, keys, appUrl: 'http://localhost:3000' };

    await connectGoogle(tx, sc, {
      email: 'a@b.c',
      refreshToken: 'rt',
      accessToken: 'at',
      expiresAt: new Date(Date.now() + 3_600_000),
      scope: 's',
    });

    return { lead, rems, g, sc };
  };

  it('without a connection the reminders stay disabled; on connect they go back to pending', () =>
    inTx(async (tx) => {
      const { lead, rems } = await world(tx);
      const g = fakeGoogle();
      const sc = { deps: g.deps, keys, appUrl: 'x' };

      await createReminder(tx, { leadId: lead.id, title: 't', dueAt: MON });
      expect(await syncReminders(tx, sc)).toMatchObject({ skipped: 'no_connection' });
      expect((await rems())[0]!.syncStatus).toBe('disabled');
      await connectGoogle(tx, sc, {
        email: 'a@b.c',
        refreshToken: 'rt',
        accessToken: 'at',
        expiresAt: new Date(Date.now() + 3_600_000),
        scope: 's',
      });
      expect((await rems())[0]!.syncStatus).toBe('pending');
      expect((await getConnection(tx))!.calendarId).toBe('cal-1');
    }));

  it('event appears, changes and disappears (create → edit → complete)', () =>
    inTx(async (tx) => {
      const { lead, rems, g, sc } = await setup(tx);
      const r = await createReminder(tx, {
        leadId: lead.id,
        title: 'Ligar',
        dueAt: MON,
        notes: 'n1',
      });

      await syncReminders(tx, sc);

      let [row] = await rems();

      expect(row).toMatchObject({ syncStatus: 'synced' });
      expect(g.events.size).toBe(1);

      const ev = [...g.events.values()][0]!;

      expect(ev.summary).toBe('Follow-up: Lead 1 – Ligar');
      expect(ev.description).toContain('https://wa.me/5541999990000');
      expect(ev.extendedProperties.private).toEqual({ crmReminderId: r.id, crmLeadId: lead.id });
      expect(ev.reminders.overrides).toEqual([
        { method: 'popup', minutes: 10 },
        { method: 'popup', minutes: 0 },
      ]);

      await updateReminder(tx, r.id, { title: 'Ligar de novo' });
      await syncReminders(tx, sc);
      expect([...g.events.values()][0]!.summary).toBe('Follow-up: Lead 1 – Ligar de novo');
      expect(g.events.size).toBe(1);

      await completeReminder(tx, r.id);
      await syncReminders(tx, sc);
      expect(g.events.size).toBe(0);
      [row] = await rems();
      expect(row).toMatchObject({ syncStatus: 'synced', googleEventId: null });
    }));

  it('an event deleted on Google (404) is recreated; cancelling an already deleted one (410) does not fail', () =>
    inTx(async (tx) => {
      const { lead, rems, g, sc } = await setup(tx);
      const r = await createReminder(tx, { leadId: lead.id, title: 'x', dueAt: MON });

      await syncReminders(tx, sc);
      g.events.clear();
      await updateReminder(tx, r.id, { title: 'y' });
      await syncReminders(tx, sc);
      expect(g.events.size).toBe(1);
      g.events.clear();
      await cancelReminder(tx, r.id);
      expect(await syncReminders(tx, sc)).toMatchObject({ errors: 0 });
      expect((await rems())[0]).toMatchObject({ syncStatus: 'synced', googleEventId: null });
    }));

  it('API failure: error with attempts++ and backoff (1 min); the job tries again', () =>
    inTx(async (tx) => {
      const { lead, rems, g, sc } = await setup(tx);
      const real = g.deps.fetch;

      g.deps.fetch = async (i, init): Promise<Response> =>
        init?.method === 'POST' ? new Response('boom', { status: 500 }) : real(i, init);
      await createReminder(tx, { leadId: lead.id, title: 'x', dueAt: MON });

      const now = new Date();

      expect(await syncReminders(tx, sc, { mode: 'after', now })).toMatchObject({ errors: 1 });

      let [row] = await rems();

      expect(row).toMatchObject({ syncStatus: 'error', syncAttempts: 1 });
      expect(row!.syncError).toContain('500');
      // within the backoff, after() does not try
      expect(await syncReminders(tx, sc, { mode: 'after', now })).toMatchObject({
        errors: 0,
        synced: 0,
      });
      g.deps.fetch = real;
      expect(await syncReminders(tx, sc, { mode: 'job', now })).toMatchObject({ synced: 1 });
      [row] = await rems();
      expect(row).toMatchObject({ syncStatus: 'synced', syncAttempts: 0 });
    }));

  it('invalid_grant: connection needs_reauth, reminders stay pending and the summary warns', () =>
    inTx(async (tx) => {
      const { lead, rems, sc } = await setup(tx, fakeGoogle({ failRefresh: true }));

      // an expired access token forces the refresh
      await tx.update(googleConnections).set({
        accessTokenExpiresAt: new Date(Date.now() - 1000),
        accessTokenEnc: encrypt('old', keys),
      });
      await createReminder(tx, { leadId: lead.id, title: 'x', dueAt: MON });
      expect(await syncReminders(tx, sc)).toMatchObject({ skipped: 'needs_reauth' });
      expect((await getConnection(tx))!.status).toBe('needs_reauth');
      expect((await rems())[0]!.syncStatus).toBe('pending');
      expect(await syncOverview(tx)).toMatchObject({ status: 'needs_reauth', pending: 1 });
      // while it needs to reconnect, nothing is attempted
      expect(await syncReminders(tx, sc)).toMatchObject({ skipped: 'needs_reauth' });
    }));

  it('re-sincronizar tudo adota o evento existente (privateExtendedProperty) e remove duplicatas', () =>
    inTx(async (tx) => {
      const { lead, rems, g, sc } = await setup(tx);
      const r = await createReminder(tx, { leadId: lead.id, title: 'x', dueAt: MON });
      // two events already exist on Google for the same reminder, and the database knows neither
      for (const id of ['old-1', 'old-2'])
        g.events.set(id, { id, extendedProperties: { private: { crmReminderId: r.id } } });
      const stats = await resyncAll(tx, sc);

      expect(stats.synced).toBe(1);
      expect(g.events.size).toBe(1);
      expect((await rems())[0]!.googleEventId).toBe('old-1');
      expect([...g.events.values()][0]!.summary).toBe('Follow-up: Lead 1 – x');
    }));

  it('reconnecting reuses the stored calendar', () =>
    inTx(async (tx) => {
      const { sc, g } = await setup(tx);
      const before = g.calls.filter((c) => c === 'POST /calendars').length;

      await connectGoogle(tx, sc, {
        email: 'a@b.c',
        refreshToken: 'rt2',
        accessToken: 'at2',
        expiresAt: new Date(Date.now() + 3_600_000),
        scope: 's',
      });
      expect(g.calls.filter((c) => c === 'POST /calendars').length).toBe(before);
    }));
});
