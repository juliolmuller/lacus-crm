import { eq } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';

import { buildDealDetail, type DealDetail, loadDealExtras } from './deals';
import { type LeadDetail, loadLeadExtras } from './lead-detail';

const { deals, dealStages, leads, niches, regions } = schema;

/**
 * A deal and its full lead detail in one call: the lead row and the
 * interactions query are shared between both halves instead of running twice.
 * The caller validates the UUID.
 */
export async function getDealWithLead(
  db: Db,
  dealId: string,
): Promise<{ deal: DealDetail; lead: LeadDetail } | null> {
  const [row] = await db
    .select({ deal: deals, stage: dealStages, lead: leads, niche: niches, region: regions })
    .from(deals)
    .innerJoin(dealStages, eq(dealStages.id, deals.stageId))
    .innerJoin(leads, eq(leads.id, deals.leadId))
    .innerJoin(niches, eq(niches.id, leads.nicheId))
    .innerJoin(regions, eq(regions.id, leads.regionId))
    .where(eq(deals.id, dealId));

  if (!row) return null;

  const { deal, stage, lead, niche, region } = row;
  const [leadExtras, dealExtras] = await Promise.all([
    loadLeadExtras(db, lead.id),
    loadDealExtras(db, dealId, lead.id),
  ]);

  return {
    deal: buildDealDetail(
      { deal, stage, lead, niche: niche.name },
      leadExtras.interactions,
      dealExtras,
    ),
    lead: { lead, niche, region, ...leadExtras },
  };
}

export type DealWithLead = NonNullable<Awaited<ReturnType<typeof getDealWithLead>>>;
