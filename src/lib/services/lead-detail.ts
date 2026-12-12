import { desc, eq } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';

import { getSetting, listTemplates } from './followup-settings';
import { getLead, getScoreSettings } from './leads';

const { interactions, deals, dealStages, reminders } = schema;

/**
 * Everything the lead panels need besides the lead row. Shared with
 * `getDealWithLead`.
 */
export async function loadLeadExtras(db: Db, leadId: string) {
  const [timeline, dealRows, reminderRows, settings, templates, profile] = await Promise.all([
    db
      .select()
      .from(interactions)
      .where(eq(interactions.leadId, leadId))
      .orderBy(desc(interactions.occurredAt))
      .limit(100),
    db
      .select({ deal: deals, stage: dealStages })
      .from(deals)
      .innerJoin(dealStages, eq(dealStages.id, deals.stageId))
      .where(eq(deals.leadId, leadId))
      .orderBy(desc(deals.createdAt)),
    db
      .select()
      .from(reminders)
      .where(eq(reminders.leadId, leadId))
      .orderBy(desc(reminders.dueAt))
      .limit(50),
    getScoreSettings(db),
    listTemplates(db),
    getSetting(db, 'owner_profile'),
  ]);

  return {
    interactions: timeline,
    deals: dealRows,
    reminders: reminderRows,
    settings,
    templates: templates.filter((t) => t.active && t.channel === 'whatsapp'),
    profile,
  };
}

/**
 * Everything the lead drawer/page shows, in one call.
 */
export async function getLeadDetail(db: Db, id: string) {
  const base = await getLead(db, id);

  if (!base) return null;

  return { ...base, ...(await loadLeadExtras(db, id)) };
}
export type LeadDetail = NonNullable<Awaited<ReturnType<typeof getLeadDetail>>>;
