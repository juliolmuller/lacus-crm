import { describe, expect, it } from 'vitest';

import { type Db } from '@/lib/db';
import { getDealWithLead } from '@/lib/services/deal-with-lead';
import { createDeal, getDealDetail, loseDeal, moveDeal } from '@/lib/services/deals';
import { logInteraction } from '@/lib/services/interactions';
import { getLeadDetail } from '@/lib/services/lead-detail';
import { listStages } from '@/lib/services/stages';

import { inTx, schema } from './db';

const { leads, niches, regions, dealStages, reminders } = schema;

const STAGES = [
  ['to_diagnose', 'A diagnosticar', 1, 'to_contact'],
  ['to_contact', 'A abordar', 2, 'to_contact'],
  ['contacted', 'Abordado', 3, 'contacted'],
  ['lost', 'Perdido', 4, 'lost'],
] as const;

async function world(tx: Db) {
  const [niche] = await tx.insert(niches).values({ name: 'N', ticket: 'high' }).returning();
  const [region] = await tx
    .insert(regions)
    .values({ state: 'PR', city: 'Curitiba', label: 'PR - Curitiba' })
    .returning();

  await tx.insert(dealStages).values(
    STAGES.map(([key, name, sort, leadStatus]) => ({
      key,
      name,
      sort,
      leadStatus,
      color: key === 'lost' ? 'stage-lost' : 'stage-1',
      isWon: false,
      isLost: key === 'lost',
      defaultProbability: 10,
    })),
  );

  const [lead] = await tx
    .insert(leads)
    .values({
      name: 'Lead 1',
      nameNormalized: 'lead 1',
      nicheId: niche!.id,
      regionId: region!.id,
    })
    .returning();
  const stages = await listStages(tx);

  return { lead: lead!, stages };
}

describe('getDealWithLead', () => {
  it('returns null for an unknown deal', async () => {
    await inTx(async (tx) => {
      await world(tx);

      expect(await getDealWithLead(tx, '00000000-0000-4000-8000-000000000000')).toBeNull();
    });
  });

  it('matches getDealDetail and getLeadDetail for a lead with history', async () => {
    await inTx(async (tx) => {
      const { lead, stages } = await world(tx);
      const first = await createDeal(tx, { leadId: lead.id, source: 'ui' });

      await logInteraction(tx, {
        leadId: lead.id,
        type: 'whatsapp',
        direction: 'outbound',
        summary: 'Oi',
      });
      await moveDeal(tx, { dealId: first.id, stageId: stages[2]!.stage.id });
      await loseDeal(tx, { dealId: first.id, reason: 'Timing' });

      const second = await createDeal(tx, { leadId: lead.id, source: 'ui' });

      await tx.insert(reminders).values([
        { leadId: lead.id, dealId: second.id, title: 'Aberto', dueAt: new Date('2030-01-01') },
        {
          leadId: lead.id,
          dealId: second.id,
          title: 'Feito',
          dueAt: new Date('2020-01-01'),
          status: 'done',
        },
      ]);

      const result = await getDealWithLead(tx, second.id);

      expect(result).not.toBeNull();
      expect(result!.deal).toEqual(await getDealDetail(tx, second.id));
      expect(result!.lead).toEqual(await getLeadDetail(tx, lead.id));
      expect(result!.lead.deals.map(({ deal }) => deal.id).sort()).toEqual(
        [first.id, second.id].sort(),
      );
    });
  });
});
