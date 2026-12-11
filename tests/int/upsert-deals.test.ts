import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { toApiError } from '@/lib/api/errors';
import { createDealOp, upsertLeadsOp } from '@/lib/api/ops';
import { type Db } from '@/lib/db';
import { createDeal, hasAnyDeal } from '@/lib/services/deals';
import { runFollowupsJob } from '@/lib/services/jobs';
import { resolveRegion, setDoNotContact } from '@/lib/services/leads';
import { UpsertError, upsertLeads } from '@/lib/services/upsert-leads';

import { inTx, schema, seedStages } from './db';
import { fakeGoogle, keys } from './google-fake';

const { auditLog, dealStageHistory, dealStages, deals, followupRules, leads, niches, reminders } =
  schema;

const REGION = 'PR - Curitiba - Xaxim';
const ctx = (): Parameters<typeof runFollowupsJob>[1] => ({
  deps: fakeGoogle().deps,
  keys,
  appUrl: 'http://localhost:3000',
});

async function world(tx: Db) {
  await seedStages(tx);
  await tx.insert(niches).values({ name: 'Nicho Deal', ticket: 'high' });
  await resolveRegion(tx, { state: 'PR', city: 'Curitiba', neighborhood: 'Xaxim', label: REGION });
}

const lead = (over: Record<string, unknown> = {}) => ({
  name: 'Clínica Alfa',
  nicheName: 'Nicho Deal',
  regionLabel: REGION,
  placeId: 'place-alfa',
  phone: '(41) 99999-1111',
  ...over,
});
const upsert = (tx: Db, runId: string, batch: Array<ReturnType<typeof lead>>) =>
  upsertLeads(tx, { runId, leads: batch }, 'mcp:tok');
const dealsOf = (tx: Db, leadId: string) => tx.select().from(deals).where(eq(deals.leadId, leadId));
const stage = async (tx: Db, key: string) =>
  (await tx.select().from(dealStages).where(eq(dealStages.key, key)))[0]!;

describe('crm_upsert_leads opens the "A diagnosticar" deal', () => {
  it('a new lead gets one open deal with history, audit and keeps its status', () =>
    inTx(async (tx) => {
      await world(tx);

      const r = await upsert(tx, 'run-1', [lead()]);
      const id = r.created[0]!.id;
      const [deal] = await dealsOf(tx, id);

      expect(deal).toMatchObject({ status: 'open', title: 'Clínica Alfa' });
      expect(deal!.stageId).toBe((await stage(tx, 'to_diagnose')).id);
      expect(r.dealsCreated).toEqual([{ ref: 'place-alfa', leadId: id, dealId: deal!.id }]);
      expect((await tx.select().from(leads).where(eq(leads.id, id)))[0]!.contactStatus).toBe('new');

      const hist = await tx
        .select()
        .from(dealStageHistory)
        .where(eq(dealStageHistory.dealId, deal!.id));

      expect(hist).toHaveLength(1);
      expect(hist[0]).toMatchObject({ fromStageId: null, source: 'prospecting' });

      const [dealAudit] = await tx
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.entity, 'deal'), eq(auditLog.entityId, deal!.id)));

      expect(dealAudit).toMatchObject({ action: 'create', actor: 'mcp:tok' });
      expect(dealAudit!.diff).toMatchObject({ leadId: id, runId: 'run-1' });

      const [leadAudit] = await tx
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.entity, 'lead'), eq(auditLog.entityId, id)));

      expect(leadAudit!.diff).toMatchObject({ dealId: deal!.id });
    }));

  it('an existing lead without any deal gets one; leads that had a deal or moved on do not', () =>
    inTx(async (tx) => {
      await world(tx);

      const names = ['Sem', 'Aberta', 'Ganha', 'Perdida', 'Abordado', 'Descartado'];
      const ids: Record<string, string> = {};

      for (const [i, n] of names.entries()) {
        const r = await upsert(tx, `seed-${n}`, [
          lead({ name: n, placeId: `p-${n}`, phone: `(41) 98888-000${i}` }),
        ]);

        ids[n] = r.created[0]!.id;
      }

      // start from a clean slate: no deal for anyone, then give some a history
      await tx.delete(deals);
      await createDeal(tx, { leadId: ids.Aberta!, source: 'ui' });
      await createDeal(tx, { leadId: ids.Ganha!, source: 'ui', stageKey: 'won' });
      await createDeal(tx, { leadId: ids.Perdida!, source: 'ui', stageKey: 'lost' });
      await tx.update(leads).set({ contactStatus: 'contacted' }).where(eq(leads.id, ids.Abordado!));
      await tx
        .update(leads)
        .set({ contactStatus: 'discarded' })
        .where(eq(leads.id, ids.Descartado!));

      const r = await upsert(
        tx,
        'run-2',
        names.map((n, i) => lead({ name: n, placeId: `p-${n}`, phone: `(41) 98888-000${i}` })),
      );

      expect(r.created).toEqual([]);
      expect(r.dealsCreated.map((d) => d.ref)).toEqual(['p-Sem']);
      expect(await dealsOf(tx, ids.Sem!)).toHaveLength(1);
      expect(await hasAnyDeal(tx, ids.Abordado!)).toBe(false);
      expect(await hasAnyDeal(tx, ids.Descartado!)).toBe(false);
      expect(await dealsOf(tx, ids.Aberta!)).toHaveLength(1);
    }));

  it('skipped and do_not_contact leads get no deal; the mixed batch lists exactly the created', () =>
    inTx(async (tx) => {
      await world(tx);

      const dnc = (
        await upsert(tx, 'a', [lead({ name: 'Bloq', placeId: 'p-b', phone: '(41) 97777-0001' })])
      ).created[0]!.id;

      await setDoNotContact(tx, dnc, { optOut: true, reason: 'test' });
      await tx.delete(deals);

      const r = await upsert(tx, 'b', [
        lead({ name: 'Nova', placeId: 'p-n', phone: '(41) 97777-0002' }),
        lead({ name: 'Bloq', placeId: 'p-b', phone: '(41) 97777-0001' }),
        lead({ name: 'Fora', placeId: 'p-f', regionLabel: 'invalid' }),
        lead({ name: 'Outro', placeId: 'p-other', phone: '(41) 97777-0002' }),
        lead({ name: 'Nova', placeId: 'p-n' }),
      ]);

      expect(r.dealsCreated.map((d) => d.ref)).toEqual(['p-n']);
      expect(r.skipped.map((s) => s.reason).sort()).toEqual([
        'duplicate_phone',
        'invalid_region',
        'suppressed', // marking "Não contatar" also suppresses the lead
      ]);
      expect(await dealsOf(tx, dnc)).toHaveLength(0);
      expect(await tx.select().from(deals)).toHaveLength(1);
    }));

  it('repeating the call (same runId) creates no second deal', () =>
    inTx(async (tx) => {
      await world(tx);

      const first = await upsert(tx, 'run-r', [lead(), lead()]);

      expect(first.dealsCreated).toHaveLength(1);

      const again = await upsert(tx, 'run-r', [lead()]);

      expect(again.dealsCreated).toEqual([]);
      expect(await tx.select().from(deals)).toHaveLength(1);
    }));

  it('an open deal in another stage is not duplicated and does not fail the batch', () =>
    inTx(async (tx) => {
      await world(tx);

      const id = (await upsert(tx, 'x', [lead()])).created[0]!.id;

      await tx.update(deals).set({ stageId: (await stage(tx, 'talking')).id });

      const r = await upsert(tx, 'y', [
        lead(),
        lead({ name: 'Beta', placeId: 'p-beta', phone: '(41) 96666-0000' }),
      ]);

      expect(r.updated).toHaveLength(1);
      expect(r.dealsCreated).toHaveLength(1);
      expect(await dealsOf(tx, id)).toHaveLength(1);
    }));

  it('a missing or archived "A diagnosticar" stage rolls the whole batch back with conflict', () =>
    inTx(async (tx) => {
      await world(tx);
      await tx
        .update(dealStages)
        .set({ archivedAt: new Date() })
        .where(eq(dealStages.key, 'to_diagnose'));

      const err = await upsert(tx, 'z', [lead()]).catch((e: unknown) => e);

      expect(err).toBeInstanceOf(UpsertError);
      expect((err as UpsertError).code).toBe('STAGE_NOT_FOUND');
      expect(toApiError(err).code).toBe('conflict');
      expect(await tx.select().from(leads)).toHaveLength(0);
      expect(await tx.select().from(deals)).toHaveLength(0);
      expect(await tx.select().from(auditLog)).toHaveLength(0);
    }));

  it('a deal_created rule does not fire on upsert nor after the reapply step', () =>
    inTx(async (tx) => {
      await world(tx);
      await tx.insert(followupRules).values({
        name: 'Nova negociação',
        trigger: 'deal_created',
        cadence: [{ offsetBusinessDays: 1, time: '09:30', title: 'Diagnosticar' }],
        cancelOn: {},
        sort: 1,
      });

      await upsert(tx, 'rule', [lead()]);
      expect(await tx.select().from(reminders)).toHaveLength(0);

      await runFollowupsJob(tx, ctx(), { executionId: 'f1', now: new Date() });
      expect(await tx.select().from(reminders)).toHaveLength(0);
    }));

  it('"Negociação parada" skips deals in "A diagnosticar" but not in other stages', () =>
    inTx(async (tx) => {
      await world(tx);

      const a = (await upsert(tx, 'st', [lead()])).created[0]!.id;
      const b = (
        await upsert(tx, 'st2', [
          lead({ name: 'Beta', placeId: 'p-beta', phone: '(41) 96666-0000' }),
        ])
      ).created[0]!.id;

      await tx.update(deals).set({ stageEnteredAt: new Date('2026-01-05T15:00:00Z') });
      await tx
        .update(deals)
        .set({ stageId: (await stage(tx, 'contacted')).id })
        .where(eq(deals.leadId, b));
      await tx.delete(reminders);

      await runFollowupsJob(tx, ctx(), {
        executionId: 'f2',
        now: new Date('2026-03-02T15:00:00Z'),
      });

      const rems = await tx.select().from(reminders);

      expect(rems.map((r) => r.leadId)).toEqual([b]);
      expect(await dealsOf(tx, a)).toHaveLength(1);
    }));

  it('the op works for a prospecting actor; crm_create_deal does not allow that scope', () =>
    inTx(async (tx) => {
      await world(tx);

      const r = (await upsertLeadsOp.run(
        upsertLeadsOp.input.parse({ runId: 'op', leads: [lead()] }),
        { db: tx, actor: 'mcp:prospecting' },
      )) as Awaited<ReturnType<typeof upsertLeads>>;

      expect(r.dealsCreated).toHaveLength(1);
      expect(upsertLeadsOp.scopes).toContain('prospecting');
      expect(createDealOp.scopes).toEqual(['write']);
    }));
});
