import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { toApiError } from '@/lib/api/errors';
import { createDealOp, updateDealOp } from '@/lib/api/ops';
import { type Db } from '@/lib/db';
import { createDeal } from '@/lib/services/deals';

import { inTx, schema } from './db';

const { leads, niches, regions, deals, dealStages, auditLog } = schema;

async function lead(tx: Db): Promise<string> {
  const [niche] = await tx.insert(niches).values({ name: 'N', ticket: 'high' }).returning();
  const [region] = await tx
    .insert(regions)
    .values({ state: 'PR', city: 'Curitiba', label: 'PR - Curitiba' })
    .returning();

  await tx.insert(dealStages).values([
    {
      key: 'to_diagnose',
      name: 'A diagnosticar',
      sort: 1,
      leadStatus: 'to_contact',
      color: 'stage-1',
      defaultProbability: 10,
    },
    {
      key: 'won',
      name: 'Ganho',
      sort: 2,
      leadStatus: 'client',
      color: 'stage-won',
      isWon: true,
      defaultProbability: 100,
    },
  ]);

  const [l] = await tx
    .insert(leads)
    .values({
      name: 'Lead 1',
      nameNormalized: 'lead 1',
      nicheId: niche!.id,
      regionId: region!.id,
    })
    .returning();

  return l!.id;
}

interface DealRow {
  id: string;
  position: string;
  stageId: string;
  status: string;
  value: null | string;
}

const ctx = (tx: Db): { actor: string; db: Db } => ({ db: tx, actor: 'mcp:test' });
const updateValue = async (tx: Db, args: unknown): Promise<DealRow> =>
  (await updateDealOp.run(updateDealOp.input.parse(args), ctx(tx))) as DealRow;
const createWithValue = async (tx: Db, args: unknown): Promise<DealRow> =>
  (await createDealOp.run(createDealOp.input.parse(args), ctx(tx))) as DealRow;

const badValues = [-1, '-1', '1.500,00', '1500,00', '10.123', '12345678901'];

describe('crm_update_deal', () => {
  it('sets a number or string value and clears it with null', () =>
    inTx(async (tx) => {
      const leadId = await lead(tx);
      const deal = await createDeal(tx, { leadId, source: 'ui' });

      expect((await updateValue(tx, { dealId: deal.id, value: 1500 })).value).toBe('1500.00');
      expect((await updateValue(tx, { dealId: deal.id, value: '2500.5' })).value).toBe('2500.50');
      expect((await updateValue(tx, { dealId: deal.id, value: null })).value).toBeNull();
    }));

  it.each(badValues)('rejects %j as validation_error on value', (value) =>
    inTx(async (tx) => {
      const leadId = await lead(tx);
      const deal = await createDeal(tx, { leadId, source: 'ui' });
      const err = await updateValue(tx, { dealId: deal.id, value }).catch((e: unknown) => e);
      const api = toApiError(err);

      expect(api.code).toBe('validation_error');
      expect(JSON.stringify(api)).toContain('value');
    }),
  );

  it('returns not_found for an unknown deal', () =>
    inTx(async (tx) => {
      const err = await updateValue(tx, {
        dealId: '00000000-0000-4000-8000-000000000000',
        value: 1,
      }).catch((e: unknown) => e);

      expect(toApiError(err).code).toBe('not_found');
    }));

  it('does not move the deal or change the lead status', () =>
    inTx(async (tx) => {
      const leadId = await lead(tx);
      const deal = await createDeal(tx, { leadId, source: 'ui' });
      const [before] = await tx.select().from(leads).where(eq(leads.id, leadId));

      await updateValue(tx, { dealId: deal.id, value: 10 });

      const [after] = await tx.select().from(deals).where(eq(deals.id, deal.id));
      const [leadAfter] = await tx.select().from(leads).where(eq(leads.id, leadId));

      expect(after?.stageId).toBe(deal.stageId);
      expect(after?.status).toBe(deal.status);
      expect(after?.position).toBe(deal.position);
      expect(leadAfter?.contactStatus).toBe(before?.contactStatus);
    }));

  it('works on a won deal', () =>
    inTx(async (tx) => {
      const leadId = await lead(tx);
      const deal = await createDeal(tx, { leadId, source: 'ui', stageKey: 'won' });
      const r = await updateValue(tx, { dealId: deal.id, value: 99 });

      expect(r.status).toBe('won');
      expect(r.value).toBe('99.00');
    }));

  it('writes an audit entry with the previous and new value', () =>
    inTx(async (tx) => {
      const leadId = await lead(tx);
      const deal = await createDeal(tx, { leadId, source: 'ui' });

      await updateValue(tx, { dealId: deal.id, value: 1500 });

      const rows = await tx.select().from(auditLog).where(eq(auditLog.entityId, deal.id));

      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        entity: 'deal',
        action: 'update',
        actor: 'mcp:test',
        diff: { value: { from: null, to: '1500.00' } },
      });
    }));

  it('records the previous value when changing and clearing', () =>
    inTx(async (tx) => {
      const leadId = await lead(tx);
      const deal = await createDeal(tx, { leadId, source: 'ui' });

      await updateValue(tx, { dealId: deal.id, value: 1500 });
      await updateValue(tx, { dealId: deal.id, value: null });

      const rows = await tx.select().from(auditLog).where(eq(auditLog.entityId, deal.id));

      expect(rows.map((r) => r.diff)).toEqual(
        expect.arrayContaining([
          { value: { from: null, to: '1500.00' } },
          { value: { from: '1500.00', to: null } },
        ]),
      );
    }));

  it('keeps the value and writes no audit entry when the input is rejected', () =>
    inTx(async (tx) => {
      const leadId = await lead(tx);
      const deal = await createDeal(tx, { leadId, source: 'ui' });

      await updateValue(tx, { dealId: deal.id, value: 1500 });
      await updateValue(tx, { dealId: deal.id, value: '1.500,00' }).catch(() => null);

      const [row] = await tx.select().from(deals).where(eq(deals.id, deal.id));
      const rows = await tx.select().from(auditLog).where(eq(auditLog.entityId, deal.id));

      expect(row?.value).toBe('1500.00');
      expect(rows).toHaveLength(1);
    }));
});

describe('crm_create_deal value', () => {
  it('normalizes string and number values', () =>
    inTx(async (tx) => {
      const leadId = await lead(tx);

      const first = await createWithValue(tx, { leadId, value: '1500' });

      expect(first.value).toBe('1500.00');

      await tx.update(deals).set({ status: 'lost' }).where(eq(deals.id, first.id));

      expect((await createWithValue(tx, { leadId, value: 1500.5 })).value).toBe('1500.50');
    }));

  it('leaves the value null when omitted', () =>
    inTx(async (tx) => {
      const leadId = await lead(tx);

      expect((await createWithValue(tx, { leadId })).value).toBeNull();
    }));

  it.each(badValues)('rejects %j as validation_error', (value) =>
    inTx(async (tx) => {
      const leadId = await lead(tx);
      const err = await createWithValue(tx, { leadId, value }).catch((e: unknown) => e);

      expect(toApiError(err).code).toBe('validation_error');
    }),
  );
});
