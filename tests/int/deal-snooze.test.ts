import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { type Db } from '@/lib/db';
import { spDateTime, spYmd } from '@/lib/followups/business-days';
import { dealActiveSql } from '@/lib/services/deal-active';
import { snoozeDeal, unsnoozeDeal } from '@/lib/services/deal-snooze';
import {
  createDeal,
  getDealDetail,
  listBoard,
  loseDeal,
  moveDeal,
  winDeal,
} from '@/lib/services/deals';
import { runResumeDealsJob } from '@/lib/services/jobs';
import { setDoNotContact } from '@/lib/services/leads';

import { inTx, schema } from './db';

const { leads, niches, regions, dealStages, deals, auditLog, reminders, settings } = schema;

const at = (ymd: string, hhmm: string): Date => spDateTime(ymd, hhmm);

// 10/03/2027 12:00 in São Paulo
const NOW = new Date('2027-03-10T15:00:00Z');

const STAGES = [
  ['to_diagnose', 1, 'to_contact'],
  ['contacted', 2, 'contacted'],
  ['won', 3, 'client'],
  ['lost', 4, 'lost'],
] as const;

async function world(tx: Db) {
  const [niche] = await tx.insert(niches).values({ name: 'N', ticket: 'high' }).returning();
  const [region] = await tx
    .insert(regions)
    .values({ state: 'PR', city: 'Curitiba', label: 'PR - Curitiba' })
    .returning();

  await tx.insert(dealStages).values(
    STAGES.map(([key, sort, leadStatus]) => ({
      key,
      name: key,
      sort,
      leadStatus,
      color: 'stage-1',
      isWon: key === 'won',
      isLost: key === 'lost',
      defaultProbability: 10,
    })),
  );

  const ls = await tx
    .insert(leads)
    .values(
      [1, 2].map((i) => ({
        name: `Lead ${i}`,
        nameNormalized: `lead ${i}`,
        nicheId: niche!.id,
        regionId: region!.id,
      })),
    )
    .returning();
  const deal = (i = 0) => createDeal(tx, { leadId: ls[i]!.id, source: 'ui' });
  const row = async (id: string) => (await tx.select().from(deals).where(eq(deals.id, id)))[0]!;
  const audits = (id: string, action?: string) =>
    tx
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.entity, 'deal'),
          eq(auditLog.entityId, id),
          ...(action ? [eq(auditLog.action, action)] : []),
        ),
      );

  const reminder = async (
    leadId: string,
    dueAt: Date,
    opts: { dealId?: string; status?: 'canceled' | 'done' | 'open' } = {},
  ) =>
    (
      await tx
        .insert(reminders)
        .values({
          leadId,
          dealId: opts.dealId,
          title: 'R',
          dueAt,
          status: opts.status ?? 'open',
          syncStatus: 'synced',
          // dirty on purpose, so the tests prove that moving a reminder resets them
          syncAttempts: 3,
          syncError: 'boom',
        })
        .returning()
    )[0]!;
  const reminderRow = async (id: string) =>
    (await tx.select().from(reminders).where(eq(reminders.id, id)))[0]!;

  return { ls, deal, row, audits, reminder, reminderRow };
}

describe('snoozeDeal / unsnoozeDeal', () => {
  it('adia, audita e permite trocar a data', () =>
    inTx(async (tx) => {
      const { deal, audits } = await world(tx);
      const d = await deal();
      const a = await snoozeDeal(tx, {
        dealId: d.id,
        until: '2027-04-01',
        actor: 'user',
        now: NOW,
      });

      expect(a.deal).toMatchObject({
        status: 'open',
        snoozedUntil: '2027-04-01',
        snoozedAt: NOW,
      });
      expect(a.remindersMoved).toBe(0);

      const b = await snoozeDeal(tx, {
        dealId: d.id,
        until: '2027-05-01',
        actor: 'user',
        now: NOW,
      });

      expect(b.deal.snoozedUntil).toBe('2027-05-01');

      const log = await audits(d.id, 'snooze');

      expect(log.map((l) => l.diff)).toEqual([
        { from: null, to: '2027-04-01', remindersMoved: 0 },
        { from: '2027-04-01', to: '2027-05-01', remindersMoved: 0 },
      ]);
    }));

  it('reactivates and audits; reactivating an active deal does nothing', () =>
    inTx(async (tx) => {
      const { deal, audits } = await world(tx);
      const d = await deal();

      expect((await unsnoozeDeal(tx, { dealId: d.id, actor: 'user' })).id).toBe(d.id);
      expect(await audits(d.id)).toHaveLength(0);

      await snoozeDeal(tx, { dealId: d.id, until: '2027-04-01', actor: 'user', now: NOW });

      const u = await unsnoozeDeal(tx, { dealId: d.id, actor: 'mcp:t1' });

      expect(u).toMatchObject({ snoozedUntil: null, snoozedAt: null });
      expect((await audits(d.id, 'unsnooze')).map((l) => [l.actor, l.diff])).toEqual([
        ['mcp:t1', { until: '2027-04-01', reason: 'manual' }],
      ]);
      // second time: no-op
      await unsnoozeDeal(tx, { dealId: d.id, actor: 'user' });
      expect(await audits(d.id, 'unsnooze')).toHaveLength(1);
    }));

  it('refuses won or lost deals, nonexistent ones and invalid dates', () =>
    inTx(async (tx) => {
      const { deal, ls } = await world(tx);
      const won = await deal(0);

      await winDeal(tx, { dealId: won.id });
      await expect(
        snoozeDeal(tx, { dealId: won.id, until: '2027-04-01', actor: 'user', now: NOW }),
      ).rejects.toMatchObject({ code: 'NOT_OPEN' });

      const lost = await createDeal(tx, { leadId: ls[1]!.id, source: 'ui' });

      await loseDeal(tx, { dealId: lost.id, reason: 'Timing' });
      await expect(
        snoozeDeal(tx, { dealId: lost.id, until: '2027-04-01', actor: 'user', now: NOW }),
      ).rejects.toMatchObject({ code: 'NOT_OPEN' });
      // reactivating a closed one: no-op
      await expect(unsnoozeDeal(tx, { dealId: lost.id, actor: 'user' })).resolves.toBeTruthy();
      await expect(
        snoozeDeal(tx, {
          dealId: '00000000-0000-4000-8000-000000000000',
          until: '2027-04-01',
          actor: 'user',
          now: NOW,
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }));

  it('invalid date becomes INVALID_DATE', () =>
    inTx(async (tx) => {
      const { deal } = await world(tx);
      const d = await deal();

      for (const until of ['2027-03-10', '2026-01-01', '2028-03-11', '2027-02-30'])
        await expect(
          snoozeDeal(tx, { dealId: d.id, until, actor: 'user', now: NOW }),
        ).rejects.toMatchObject({ code: 'INVALID_DATE' });
    }));
});

describe('encerrar limpa o adiamento', () => {
  it('ganho e perda', () =>
    inTx(async (tx) => {
      const { deal, ls, row } = await world(tx);
      const a = await deal(0);
      const b = await createDeal(tx, { leadId: ls[1]!.id, source: 'ui' });

      for (const d of [a, b])
        await snoozeDeal(tx, { dealId: d.id, until: '2027-04-01', actor: 'user', now: NOW });

      await winDeal(tx, { dealId: a.id });
      await loseDeal(tx, { dealId: b.id, reason: 'Timing' });

      for (const d of [a, b])
        expect(await row(d.id)).toMatchObject({ snoozedUntil: null, snoozedAt: null });
    }));

  it('"Não contatar" on the lead', () =>
    inTx(async (tx) => {
      const { deal, ls, row } = await world(tx);
      const d = await deal();

      await snoozeDeal(tx, { dealId: d.id, until: '2027-04-01', actor: 'user', now: NOW });
      await setDoNotContact(tx, ls[0]!.id, { optOut: true, reason: 'pediu' });
      expect(await row(d.id)).toMatchObject({
        status: 'lost',
        snoozedUntil: null,
        snoozedAt: null,
      });
    }));
});

describe('read rules and constraints', () => {
  it('a snoozed deal still blocks a second open one on the lead', () =>
    inTx(async (tx) => {
      const { deal, ls } = await world(tx);
      const d = await deal();

      await snoozeDeal(tx, { dealId: d.id, until: '2027-04-01', actor: 'user', now: NOW });
      await expect(createDeal(tx, { leadId: ls[0]!.id, source: 'ui' })).rejects.toMatchObject({
        code: 'OPEN_EXISTS',
      });
    }));

  it('CHECK: only one of the fields filled is refused', () =>
    inTx(async (tx) => {
      const { deal } = await world(tx);
      const d = await deal();

      await expect(
        tx.transaction((sp) =>
          sp.update(deals).set({ snoozedUntil: '2027-04-01' }).where(eq(deals.id, d.id)),
        ),
      ).rejects.toSatisfy(
        (e: { cause?: { code?: string }; code?: string }) => (e.cause?.code ?? e.code) === '23514',
      );
    }));

  it('the board and the detail expose snoozedUntil', () =>
    inTx(async (tx) => {
      const { deal } = await world(tx);
      const d = await deal();

      await snoozeDeal(tx, { dealId: d.id, until: '2027-04-01', actor: 'user', now: NOW });

      const { cards } = await listBoard(tx, { includeSnoozed: true, today: spYmd(NOW) });
      const card = cards.find((c) => c.id === d.id);

      expect(card?.snoozedUntil).toBe('2027-04-01');
      expect(card?.snoozed).toBe(true);
      expect((await getDealDetail(tx, d.id))?.deal.snoozedUntil).toBe('2027-04-01');
    }));

  describe('listBoard', () => {
    const today = spYmd(NOW);
    const setup = async (tx: Db) => {
      const w = await world(tx);
      const snoozed = await w.deal(0);
      const sibling = await w.deal(1);

      await tx.update(deals).set({ value: '1000.00' }).where(eq(deals.id, snoozed.id));
      await tx.update(deals).set({ value: '500.00' }).where(eq(deals.id, sibling.id));
      await snoozeDeal(tx, { dealId: snoozed.id, until: '2027-04-01', actor: 'user', now: NOW });

      return { snoozed, sibling };
    };
    const first = (stages: Array<{ count: number; total: string }>) => stages[0]!;

    it('hides postponed deals, counts and sums by default', () =>
      inTx(async (tx) => {
        const { snoozed, sibling } = await setup(tx);
        const { cards, stages, snoozedCount } = await listBoard(tx, { today });

        expect(cards.map((c) => c.id)).toEqual([sibling.id]);
        expect(first(stages)).toMatchObject({ count: 1, total: '500.00' });
        expect(snoozedCount).toBe(1);
        expect(cards.some((c) => c.id === snoozed.id)).toBe(false);
      }));

    it('shows them, with counts and sums, when includeSnoozed is set', () =>
      inTx(async (tx) => {
        const { snoozed } = await setup(tx);
        const { cards, stages, snoozedCount } = await listBoard(tx, {
          includeSnoozed: true,
          today,
        });

        expect(cards.find((c) => c.id === snoozed.id)).toMatchObject({
          snoozed: true,
          snoozedUntil: '2027-04-01',
        });
        expect(first(stages)).toMatchObject({ count: 2, total: '1500.00' });
        expect(snoozedCount).toBe(1);
      }));

    it('treats a deal whose resume date is today as active', () =>
      inTx(async (tx) => {
        const { snoozed } = await setup(tx);
        const { cards, stages, snoozedCount } = await listBoard(tx, { today: '2027-04-01' });

        expect(cards.find((c) => c.id === snoozed.id)).toMatchObject({ snoozed: false });
        expect(first(stages).count).toBe(2);
        expect(snoozedCount).toBe(0);
      }));

    it('keeps the postponement when the deal moves to another open stage', () =>
      inTx(async (tx) => {
        const { snoozed } = await setup(tx);
        const [contacted] = await tx
          .select()
          .from(dealStages)
          .where(eq(dealStages.key, 'contacted'));

        await moveDeal(tx, {
          dealId: snoozed.id,
          stageId: contacted!.id,
          prevId: null,
          nextId: null,
        });

        const { cards, snoozedCount } = await listBoard(tx, { today });

        expect(cards.some((c) => c.id === snoozed.id)).toBe(false);
        expect(snoozedCount).toBe(1);
        expect(
          (await listBoard(tx, { includeSnoozed: true, today })).cards.find(
            (c) => c.id === snoozed.id,
          ),
        ).toMatchObject({ stageId: contacted!.id, snoozedUntil: '2027-04-01' });
      }));
  });

  it('dealActiveSql: tomorrow out, today in', () =>
    inTx(async (tx) => {
      const { deal, ls } = await world(tx);
      const a = await deal(0);
      const b = await createDeal(tx, { leadId: ls[1]!.id, source: 'ui' });

      await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
      await snoozeDeal(tx, { dealId: b.id, until: '2027-03-12', actor: 'user', now: NOW });

      const ids = async (today: string) =>
        (await tx.select({ id: deals.id }).from(deals).where(dealActiveSql(today)))
          .map((r) => r.id)
          .sort();

      expect(await ids('2027-03-10')).toEqual([]);
      expect(await ids('2027-03-11')).toEqual([a.id]);
      expect(await ids('2027-03-12')).toEqual([a.id, b.id].sort());
    }));
});

describe('daily resume-deals job', () => {
  it('resumes only the deals whose date has arrived, idempotently and audited', () =>
    inTx(async (tx) => {
      const { deal, ls, row, audits } = await world(tx);
      const a = await deal(0);
      const b = await createDeal(tx, { leadId: ls[1]!.id, source: 'ui' });

      await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
      await snoozeDeal(tx, { dealId: b.id, until: '2027-03-12', actor: 'user', now: NOW });

      // 06:00 UTC = 03:00 in São Paulo, already on the 11th
      const now = new Date('2027-03-11T06:00:00Z');
      const r1 = await runResumeDealsJob(tx, { executionId: 'r1', now });

      expect(r1.duplicate === false && r1.stats.resumed).toEqual({ deals: 1, reminders: 1 });
      expect(await row(a.id)).toMatchObject({ snoozedUntil: null, snoozedAt: null });
      expect(await row(b.id)).toMatchObject({ snoozedUntil: '2027-03-12' });
      expect(await audits(a.id, 'unsnooze')).toMatchObject([
        { actor: 'job', diff: { until: '2027-03-11', reason: 'due', reminderCreated: true } },
      ]);

      const r2 = await runResumeDealsJob(tx, { executionId: 'r2', now });

      expect(r2.duplicate === false && r2.stats.resumed).toEqual({ deals: 0, reminders: 0 });
      expect(await audits(a.id, 'unsnooze')).toHaveLength(1);
      expect(await runResumeDealsJob(tx, { executionId: 'r2', now })).toEqual({ duplicate: true });
    }));

  it('before São Paulo midnight it does not resume yet; recovers missed days', () =>
    inTx(async (tx) => {
      const { deal, row } = await world(tx);
      const a = await deal();

      await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
      // 02:59 UTC on the 11th = 23:59 on the 10th in São Paulo
      await runResumeDealsJob(tx, { now: new Date('2027-03-11T02:59:00Z') });

      expect((await row(a.id)).snoozedUntil).toBe('2027-03-11');

      // one day job failed: the 14th one still resumes
      const r = await runResumeDealsJob(tx, { now: new Date('2027-03-14T06:00:00Z') });

      expect(r.duplicate === false && r.stats.resumed).toEqual({ deals: 1, reminders: 1 });
      expect((await row(a.id)).snoozedUntil).toBeNull();
    }));

  it('does not touch a won or lost deal', () =>
    inTx(async (tx) => {
      const { deal, row } = await world(tx);
      const a = await deal();

      await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
      await winDeal(tx, { dealId: a.id });

      const r = await runResumeDealsJob(tx, { now: new Date('2027-03-11T06:00:00Z') });

      expect(r.duplicate === false && r.stats.resumed).toEqual({ deals: 0, reminders: 0 });
      expect((await row(a.id)).status).toBe('won');
    }));

  describe('"Retomar negociação" reminder', () => {
    const resumeRems = (tx: Db, dealId: string) =>
      tx
        .select()
        .from(reminders)
        .where(and(eq(reminders.dealId, dealId), eq(reminders.title, 'Retomar negociação')));

    it('creates one open reminder at 09:00 when the deal has none, and audits it', () =>
      inTx(async (tx) => {
        const { deal, audits } = await world(tx);
        const a = await deal(0);

        await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
        await runResumeDealsJob(tx, { now: new Date('2027-03-11T06:00:00Z') });

        expect(await resumeRems(tx, a.id)).toMatchObject([
          {
            status: 'open',
            source: 'rule',
            syncStatus: 'pending',
            dedupeKey: `resume:${a.id}:2027-03-11`,
            dueAt: spDateTime('2027-03-11', '09:00'),
          },
        ]);
        expect((await audits(a.id, 'unsnooze'))[0]!.diff).toMatchObject({
          reminderCreated: true,
        });
      }));

    it('creates nothing when the deal already has an open reminder', () =>
      inTx(async (tx) => {
        const { deal, ls, reminder, audits } = await world(tx);
        const a = await deal(0);

        await reminder(ls[0]!.id, at('2027-03-20', '10:00'), { dealId: a.id });
        await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });

        const r = await runResumeDealsJob(tx, { now: new Date('2027-03-11T06:00:00Z') });

        expect(r.duplicate === false && r.stats.resumed).toEqual({ deals: 1, reminders: 0 });
        expect(await resumeRems(tx, a.id)).toHaveLength(0);
        expect((await audits(a.id, 'unsnooze'))[0]!.diff).toMatchObject({
          reminderCreated: false,
        });
      }));

    it('is idempotent, including a restored resume date', () =>
      inTx(async (tx) => {
        const { deal, row } = await world(tx);
        const a = await deal(0);
        const day = new Date('2027-03-11T06:00:00Z');

        await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
        await runResumeDealsJob(tx, { executionId: 'x1', now: day });

        const r2 = await runResumeDealsJob(tx, { executionId: 'x2', now: day });

        expect(r2.duplicate === false && r2.stats.resumed).toEqual({ deals: 0, reminders: 0 });
        expect(await resumeRems(tx, a.id)).toHaveLength(1);

        // the reminder is done, the date is restored by hand: the dedupe key blocks a duplicate
        await tx.update(reminders).set({ status: 'done' }).where(eq(reminders.dealId, a.id));
        await tx
          .update(deals)
          .set({ snoozedUntil: '2027-03-11', snoozedAt: NOW })
          .where(eq(deals.id, a.id));

        const r3 = await runResumeDealsJob(tx, { executionId: 'x3', now: day });

        expect(r3.duplicate === false && r3.stats.resumed).toEqual({ deals: 1, reminders: 0 });
        expect(await resumeRems(tx, a.id)).toHaveLength(1);
        expect((await row(a.id)).snoozedUntil).toBeNull();
      }));

    it('recovery run: due on the run day, keyed by the cleared date', () =>
      inTx(async (tx) => {
        const { deal } = await world(tx);
        const a = await deal(0);

        await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
        await runResumeDealsJob(tx, { now: new Date('2027-03-14T06:00:00Z') });

        expect(await resumeRems(tx, a.id)).toMatchObject([
          {
            dueAt: spDateTime('2027-03-14', '09:00'),
            dedupeKey: `resume:${a.id}:2027-03-11`,
          },
        ]);
      }));

    it('resumes a deal of a do-not-contact lead without a reminder and without failing', () =>
      inTx(async (tx) => {
        const { deal, ls, row } = await world(tx);
        const a = await deal(0);

        await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
        await tx.update(leads).set({ doNotContact: true }).where(eq(leads.id, ls[0]!.id));

        const r = await runResumeDealsJob(tx, { now: new Date('2027-03-11T06:00:00Z') });

        expect(r.duplicate === false && r.stats.resumed).toEqual({ deals: 1, reminders: 0 });
        expect((await row(a.id)).snoozedUntil).toBeNull();
        expect(await resumeRems(tx, a.id)).toHaveLength(0);
      }));

    it('manual unsnoozeDeal creates no reminder', () =>
      inTx(async (tx) => {
        const { deal } = await world(tx);
        const a = await deal(0);

        await snoozeDeal(tx, { dealId: a.id, until: '2027-03-11', actor: 'user', now: NOW });
        await unsnoozeDeal(tx, { dealId: a.id, actor: 'user' });

        expect(await tx.select().from(reminders).where(eq(reminders.dealId, a.id))).toHaveLength(0);
      }));
  });
});

describe('snoozeDeal recalculates reminders', () => {
  it('moves the open reminders of the deal and marks them for re-sync', () =>
    inTx(async (tx) => {
      const { deal, ls, reminder, reminderRow, audits } = await world(tx);
      const d = await deal(0);
      const other = await createDeal(tx, { leadId: ls[1]!.id, source: 'ui' });
      const overdue = await reminder(ls[0]!.id, at('2027-03-08', '16:00'), { dealId: d.id });
      const same = await reminder(ls[0]!.id, at('2027-03-10', '08:00'), { dealId: d.id });
      const future = await reminder(ls[0]!.id, at('2027-03-12', '09:30'), { dealId: d.id });
      const done = await reminder(ls[0]!.id, at('2027-03-12', '09:30'), {
        dealId: d.id,
        status: 'done',
      });
      const canceled = await reminder(ls[0]!.id, at('2027-03-12', '09:30'), {
        dealId: d.id,
        status: 'canceled',
      });
      const noDeal = await reminder(ls[0]!.id, at('2027-03-12', '09:30'));
      const otherDeal = await reminder(ls[1]!.id, at('2027-03-12', '09:30'), {
        dealId: other.id,
      });

      const r = await snoozeDeal(tx, {
        dealId: d.id,
        until: '2027-03-25',
        actor: 'user',
        now: NOW,
      });

      expect(r.remindersMoved).toBe(3);

      for (const [row, due] of [
        [overdue, at('2027-03-25', '16:00')],
        [same, at('2027-03-25', '08:00')],
        [future, at('2027-03-30', '09:30')],
      ] as const)
        expect(await reminderRow(row.id)).toMatchObject({
          dueAt: due,
          syncStatus: 'pending',
          syncAttempts: 0,
          syncError: null,
        });

      for (const row of [done, canceled, noDeal, otherDeal])
        expect(await reminderRow(row.id)).toMatchObject({
          dueAt: row.dueAt,
          syncStatus: 'synced',
          syncAttempts: 3,
          syncError: 'boom',
        });

      expect((await audits(d.id, 'snooze')).map((l) => l.diff)).toEqual([
        { from: null, to: '2027-03-25', remindersMoved: 3 },
      ]);
    }));

  it('counts from the previous resume date when snoozed twice', () =>
    inTx(async (tx) => {
      const { deal, ls, reminder, reminderRow } = await world(tx);
      const d = await deal();
      const r = await reminder(ls[0]!.id, at('2027-03-12', '09:30'), { dealId: d.id });

      await snoozeDeal(tx, { dealId: d.id, until: '2027-03-25', actor: 'user', now: NOW });
      expect((await reminderRow(r.id)).dueAt).toEqual(at('2027-03-30', '09:30'));

      await snoozeDeal(tx, { dealId: d.id, until: '2027-04-08', actor: 'user', now: NOW });
      expect((await reminderRow(r.id)).dueAt).toEqual(at('2027-04-12', '09:30'));
    }));

  it('does not move reminders when unsnoozing or resuming', () =>
    inTx(async (tx) => {
      const { deal, ls, reminder, reminderRow } = await world(tx);
      const a = await deal(0);
      const b = await createDeal(tx, { leadId: ls[1]!.id, source: 'ui' });
      const ra = await reminder(ls[0]!.id, at('2027-03-12', '09:30'), { dealId: a.id });
      const rb = await reminder(ls[1]!.id, at('2027-03-12', '09:30'), { dealId: b.id });

      await snoozeDeal(tx, { dealId: a.id, until: '2027-03-25', actor: 'user', now: NOW });
      await snoozeDeal(tx, { dealId: b.id, until: '2027-03-12', actor: 'user', now: NOW });

      const movedA = (await reminderRow(ra.id)).dueAt;
      const movedB = (await reminderRow(rb.id)).dueAt;

      await unsnoozeDeal(tx, { dealId: a.id, actor: 'user' });
      await runResumeDealsJob(tx, { now: new Date('2027-03-12T06:00:00Z') });

      expect((await reminderRow(ra.id)).dueAt).toEqual(movedA);
      expect((await reminderRow(rb.id)).dueAt).toEqual(movedB);
    }));

  it('counts from today when the resume date has passed but was not cleared yet', () =>
    inTx(async (tx) => {
      const { deal, ls, reminder, reminderRow } = await world(tx);
      const d = await deal();
      const r = await reminder(ls[0]!.id, at('2027-03-12', '09:30'), { dealId: d.id });

      await snoozeDeal(tx, { dealId: d.id, until: '2027-03-15', actor: 'user', now: NOW });
      // offset 2 from 03-10 -> 03-17
      expect((await reminderRow(r.id)).dueAt).toEqual(at('2027-03-17', '09:30'));

      // on 03-16 the old date has passed: base is today (03-16), offset 1
      await snoozeDeal(tx, {
        dealId: d.id,
        until: '2027-03-22',
        actor: 'user',
        now: new Date('2027-03-16T15:00:00Z'),
      });
      expect((await reminderRow(r.id)).dueAt).toEqual(at('2027-03-23', '09:30'));
    }));

  it('skips extra holidays from the business calendar settings', () =>
    inTx(async (tx) => {
      const { deal, ls, reminder, reminderRow } = await world(tx);
      const d = await deal();
      const r = await reminder(ls[0]!.id, at('2027-03-12', '09:30'), { dealId: d.id });
      const value = { extraHolidays: [{ date: '2027-03-30', name: 'Extra' }] };

      await tx
        .insert(settings)
        .values({ key: 'business_calendar', value })
        .onConflictDoUpdate({ target: settings.key, set: { value } });
      await snoozeDeal(tx, { dealId: d.id, until: '2027-03-25', actor: 'user', now: NOW });

      // offset 2 from 03-10: 03-26 is Good Friday and 03-30 is the extra holiday -> 03-31
      expect((await reminderRow(r.id)).dueAt).toEqual(at('2027-03-31', '09:30'));
    }));

  it('does not count or re-sync reminders whose date does not change', () =>
    inTx(async (tx) => {
      const { deal, ls, reminder, reminderRow, audits } = await world(tx);
      const d = await deal();
      const r = await reminder(ls[0]!.id, at('2027-03-12', '09:30'), { dealId: d.id });

      await snoozeDeal(tx, { dealId: d.id, until: '2027-03-25', actor: 'user', now: NOW });

      const first = await reminderRow(r.id);

      // simulates a finished sync, so a wrongly re-marked row would show up
      await tx
        .update(reminders)
        .set({ syncStatus: 'synced', syncAttempts: 0, syncError: null })
        .where(eq(reminders.id, r.id));

      const again = await snoozeDeal(tx, {
        dealId: d.id,
        until: '2027-03-25',
        actor: 'user',
        now: NOW,
      });

      expect(again.remindersMoved).toBe(0);
      expect(await reminderRow(r.id)).toMatchObject({ dueAt: first.dueAt, syncStatus: 'synced' });
      expect((await audits(d.id, 'snooze')).map((l) => l.diff)).toEqual([
        { from: null, to: '2027-03-25', remindersMoved: 1 },
        { from: '2027-03-25', to: '2027-03-25', remindersMoved: 0 },
      ]);
    }));

  it('keeps the seconds of a reminder, so postponing again to the same date moves nothing', () =>
    inTx(async (tx) => {
      const { ls, deal, reminder, reminderRow } = await world(tx);
      const d = await deal();
      // created over MCP with a sub-minute part
      const r = await reminder(ls[0]!.id, new Date(at('2027-03-12', '09:30').getTime() + 45_123), {
        dealId: d.id,
      });

      await snoozeDeal(tx, { dealId: d.id, until: '2027-03-25', actor: 'user', now: NOW });

      const first = await reminderRow(r.id);

      expect(first.dueAt).toEqual(new Date(at('2027-03-30', '09:30').getTime() + 45_123));

      await tx
        .update(reminders)
        .set({ syncStatus: 'synced', syncAttempts: 0, syncError: null })
        .where(eq(reminders.id, r.id));

      const again = await snoozeDeal(tx, {
        dealId: d.id,
        until: '2027-03-25',
        actor: 'user',
        now: NOW,
      });

      expect(again.remindersMoved).toBe(0);
      expect(await reminderRow(r.id)).toMatchObject({ dueAt: first.dueAt, syncStatus: 'synced' });
    }));
});
