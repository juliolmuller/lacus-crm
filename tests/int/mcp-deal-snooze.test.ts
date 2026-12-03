import { and, eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';

import { type IssueDetail, toApiError } from '@/lib/api/errors';
import {
  ALL_OPS,
  createDealOp,
  getLeadFull,
  moveDealOp,
  opByName,
  snoozeDealOp,
  unsnoozeDealOp,
} from '@/lib/api/ops';
import { type Db } from '@/lib/db';
import { spDateTime, spYmd } from '@/lib/followups/business-days';
import { addOneYear } from '@/lib/funnel/deal-snooze';
import { createDeal, loseDeal, winDeal } from '@/lib/services/deals';
import { allows } from '@/lib/services/tokens';

import { inTx, schema } from './db';

vi.mock('server-only', () => ({}));

const { leads, niches, regions, dealStages, auditLog, reminders } = schema;

const STAGES = [
  ['to_diagnose', 1, 'to_contact'],
  ['contacted', 2, 'contacted'],
  ['won', 3, 'client'],
  ['lost', 4, 'lost'],
] as const;

const ctx = (tx: Db) => ({ db: tx, actor: 'mcp:test' }) as never;

const plusDays = (ymd: string, n: number): string => {
  const d = new Date(`${ymd}T12:00:00Z`);

  d.setUTCDate(d.getUTCDate() + n);

  return d.toISOString().slice(0, 10);
};

const today = (): string => spYmd(new Date());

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
  const leadId = ls[0]!.id;
  const deal = await createDeal(tx, { leadId, source: 'ui' });

  return { leadId, otherLeadId: ls[1]!.id, deal };
}

const snooze = async (tx: Db, args: unknown) =>
  (await snoozeDealOp.run(snoozeDealOp.input.parse(args), ctx(tx))) as {
    deal: { snoozedAt: Date | null; snoozedUntil: null | string };
    remindersMoved: number;
  };

const unsnooze = async (tx: Db, args: unknown) =>
  (await unsnoozeDealOp.run(unsnoozeDealOp.input.parse(args), ctx(tx))) as {
    id: string;
    snoozedAt: Date | null;
    snoozedUntil: null | string;
  };

async function failure(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    return toApiError(e);
  }

  throw new Error('expected a failure');
}

const audits = (tx: Db, dealId: string, action: string) =>
  tx
    .select()
    .from(auditLog)
    .where(
      and(eq(auditLog.entity, 'deal'), eq(auditLog.entityId, dealId), eq(auditLog.action, action)),
    );

describe('crm_snooze_deal', () => {
  it('postpones, moves the open reminders and audits with the caller as actor', () =>
    inTx(async (tx) => {
      const { leadId, deal } = await world(tx);
      const dueAt = spDateTime(plusDays(today(), 3), '10:00');
      const [r] = await tx
        .insert(reminders)
        .values({ leadId, dealId: deal.id, title: 'R', dueAt, syncStatus: 'synced' })
        .returning();
      const resumeOn = plusDays(today(), 10);
      const out = await snooze(tx, { dealId: deal.id, resume_on: resumeOn });

      expect(out.deal.snoozedUntil).toBe(resumeOn);
      expect(out.deal.snoozedAt).toBeInstanceOf(Date);
      expect(out.remindersMoved).toBe(1);

      const [after] = await tx.select().from(reminders).where(eq(reminders.id, r!.id));

      expect(after!.dueAt.getTime()).not.toBe(dueAt.getTime());
      // overdue and same-day reminders land on the resume date; the rest keep their offset after it
      expect(after!.dueAt.getTime()).toBeGreaterThanOrEqual(
        spDateTime(resumeOn, '00:00').getTime(),
      );
      expect(after!.syncStatus).toBe('pending');

      const log = await audits(tx, deal.id, 'snooze');

      expect(log).toHaveLength(1);
      expect(log[0]!.actor).toBe('mcp:test');
    }));

  it('rejects a malformed date as validation_error on resume_on', () => {
    for (const bad of ['2026-13-01', 'amanhã']) {
      try {
        snoozeDealOp.input.parse({ dealId: crypto.randomUUID(), resume_on: bad });
        throw new Error('expected a failure');
      } catch (e) {
        const err = toApiError(e);

        expect(err.code).toBe('validation_error');
        expect((err.details as IssueDetail[])[0]?.path).toBe('resume_on');
      }
    }
  });

  it('rejects today, the past and more than one year ahead; accepts exactly one year', () =>
    inTx(async (tx) => {
      const { deal } = await world(tx);
      const limit = addOneYear(today());

      for (const bad of [today(), plusDays(today(), -1), plusDays(limit, 1)]) {
        const e = await failure(() => snooze(tx, { dealId: deal.id, resume_on: bad }));

        expect(e.code).toBe('validation_error');

        if (bad === today())
          expect(e.message).toBe('A data de retomada precisa ser depois de hoje.');
      }

      expect((await snooze(tx, { dealId: deal.id, resume_on: limit })).deal.snoozedUntil).toBe(
        limit,
      );
    }));

  it('returns not_found for an unknown deal', () =>
    inTx(async (tx) => {
      await world(tx);

      const e = await failure(() =>
        snooze(tx, { dealId: crypto.randomUUID(), resume_on: plusDays(today(), 5) }),
      );

      expect(e.code).toBe('not_found');
    }));

  it('returns conflict for won and lost deals', () =>
    inTx(async (tx) => {
      const { otherLeadId, deal } = await world(tx);

      await winDeal(tx, { dealId: deal.id });

      const won = await failure(() =>
        snooze(tx, { dealId: deal.id, resume_on: plusDays(today(), 5) }),
      );

      expect(won.code).toBe('conflict');

      const other = await createDeal(tx, { leadId: otherLeadId, source: 'ui' });

      await loseDeal(tx, { dealId: other.id, reason: 'x' });

      const lost = await failure(() =>
        snooze(tx, { dealId: other.id, resume_on: plusDays(today(), 5) }),
      );

      expect(lost.code).toBe('conflict');
    }));
});

describe('crm_unsnooze_deal', () => {
  it('clears the postponement, audits, and is a no-op the second time', () =>
    inTx(async (tx) => {
      const { deal } = await world(tx);

      await snooze(tx, { dealId: deal.id, resume_on: plusDays(today(), 5) });

      const out = await unsnooze(tx, { dealId: deal.id });

      expect(out).toMatchObject({ snoozedUntil: null, snoozedAt: null });
      expect(await audits(tx, deal.id, 'unsnooze')).toHaveLength(1);

      const again = await unsnooze(tx, { dealId: deal.id });

      expect(again.id).toBe(deal.id);
      expect(await audits(tx, deal.id, 'unsnooze')).toHaveLength(1);
    }));

  it('returns not_found for an unknown deal', () =>
    inTx(async (tx) => {
      await world(tx);

      const e = await failure(() => unsnooze(tx, { dealId: crypto.randomUUID() }));

      expect(e.code).toBe('not_found');
    }));
});

describe('postponement in the deal data returned over MCP', () => {
  it('crm_get_lead shows snoozedUntil and snoozedAt, and clears them after unsnooze', () =>
    inTx(async (tx) => {
      const { leadId, deal } = await world(tx);
      const resumeOn = plusDays(today(), 7);
      const get = async () =>
        (await getLeadFull.run(getLeadFull.input.parse({ id: leadId }), ctx(tx))) as {
          openDeal: { snoozedAt: Date | null; snoozedUntil: null | string };
        };

      await snooze(tx, { dealId: deal.id, resume_on: resumeOn });

      const a = await get();

      expect(a.openDeal.snoozedUntil).toBe(resumeOn);
      expect(a.openDeal.snoozedAt).toBeInstanceOf(Date);

      await unsnooze(tx, { dealId: deal.id });

      const b = await get();

      expect(b.openDeal.snoozedUntil).toBeNull();
      expect(b.openDeal.snoozedAt).toBeNull();
    }));

  it('crm_move_deal keeps the date and crm_create_deal returns null', () =>
    inTx(async (tx) => {
      const { otherLeadId, deal } = await world(tx);
      const resumeOn = plusDays(today(), 7);

      await snooze(tx, { dealId: deal.id, resume_on: resumeOn });

      const moved = (await moveDealOp.run(
        moveDealOp.input.parse({ dealId: deal.id, stageKey: 'contacted' }),
        ctx(tx),
      )) as { deal: { snoozedUntil: null | string } };

      expect(moved.deal.snoozedUntil).toBe(resumeOn);

      const created = (await createDealOp.run(
        createDealOp.input.parse({ leadId: otherLeadId }),
        ctx(tx),
      )) as { snoozedUntil: null | string };

      expect(created.snoozedUntil).toBeNull();
    }));
});

describe('metadata', () => {
  it('needs write, is registered, and is not exposed to the prospecting endpoint', () => {
    for (const o of [snoozeDealOp, unsnoozeDealOp]) {
      expect(o.scopes).toEqual(['write']);
      expect(allows(['read'], o.scopes)).toBe(false);
      expect(allows(['write'], o.scopes)).toBe(true);
      expect(ALL_OPS).toContain(o);
      expect(opByName.get(o.name)).toBeDefined();
      expect('prospecting' in o && o.prospecting).toBeFalsy();
    }
  });
});
