import { and, eq, inArray, like } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { type FollowupEvent, planFollowups, type RuleRow } from '@/lib/followups/engine';
import { cadence, cancelOn } from '@/lib/validation/followups';
import { parseSetting, settingDefaults } from '@/lib/validation/settings';

const { followupRules, interactions, leads, reminders, settings } = schema;

type Source = (typeof schema.actorSource.enumValues)[number];

/**
 * Origins whose events never fire stage rules (bulk-loaded data, not an owner
 * action).
 */
const RULELESS_SOURCES: ReadonlySet<Source> = new Set<Source>(['import', 'prospecting']);

export type RuleEvent =
  | {
      dealId: null | string;
      interactionId: string;
      leadId: string;
      /**
       * Meeting date (YYYY-MM-DD) and "resume in N business days", provided in
       * the interaction.
       */
      meetingOn?: string;
      resumeInDays?: number;
      type: 'interaction_logged';
    }
  | {
      dealId: string;
      fromStageId: null | number;
      historyId?: number;
      leadId: string;
      source?: Source;
      stageId: number;
      type: 'deal_stage_entered';
    }
  | {
      dealId: string;
      historyId?: number;
      leadId: string;
      source?: Source;
      stageId: number;
      type: 'deal_created';
    };

export async function loadRules(db: Db): Promise<RuleRow[]> {
  const rows = await db
    .select()
    .from(followupRules)
    .where(eq(followupRules.active, true))
    .orderBy(followupRules.sort, followupRules.id);

  return rows.flatMap((r) => {
    const c = cadence.safeParse(r.cadence);
    const o = cancelOn.safeParse(r.cancelOn);

    return c.success && o.success ? [{ ...r, cadence: c.data, cancelOn: o.data }] : [];
  });
}

export async function businessCalendar(
  db: Db,
): Promise<{ extraHolidays: Array<{ date: string; name: string }> }> {
  const [row] = await db.select().from(settings).where(eq(settings.key, 'business_calendar'));

  return parseSetting('business_calendar', row?.value ?? settingDefaults.business_calendar);
}

/**
 * Follow-up engine (SPEC 11): in the same transaction as the event, cancels
 * reminders (cancel_on and, on deal events, a replaced cadence) and creates the
 * new ones, with `dedupe_key` (reapplying does not duplicate). On interactions,
 * if an open reminder of any origin remains, creates nothing. Returns the
 * created ids. Import events and "Não contatar" leads generate nothing.
 * `replay` (job) only creates. `skipRuleIds` / `skipFirstContact`: the event
 * executes a reminder, so its cadence step (and, for a reminder with a ready
 * message, the first-contact rule) does not start. A backdated interaction
 * (`recorded_at` set, see `recordedAtFor`) never creates an overdue reminder:
 * `planFollowups` collapses its past steps into the last one, due now.
 */
export async function applyRules(
  tx: Db,
  event: RuleEvent,
  opts: { now?: Date; replay?: boolean; skipFirstContact?: boolean; skipRuleIds?: number[] } = {},
): Promise<string[]> {
  const [lead] = await tx.select().from(leads).where(eq(leads.id, event.leadId));

  if (!lead || lead.doNotContact) return [];

  const now = opts.now ?? new Date();

  let fe: FollowupEvent;

  if (event.type === 'interaction_logged') {
    const [i] = await tx
      .select()
      .from(interactions)
      .where(eq(interactions.id, event.interactionId));

    if (!i || i.createdBy === 'import') return [];

    fe = {
      kind: 'interaction_logged',
      anchor: i.id,
      dealId: event.dealId,
      type: i.type,
      direction: i.direction,
      outcome: i.outcome,
      at: i.occurredAt,
      backdated: i.recordedAt !== null,
      now,
      leadStatus: lead.contactStatus,
      meetingOn: event.meetingOn,
      resumeInDays: event.resumeInDays,
    };
  } else {
    if (event.source && RULELESS_SOURCES.has(event.source)) return [];

    fe = {
      kind: event.type,
      anchor: String(event.historyId ?? event.dealId),
      dealId: event.dealId,
      stageId: event.stageId,
      at: now,
    };
  }

  const rules = await loadRules(tx);
  const open = await tx
    .select({ id: reminders.id, ruleId: reminders.ruleId, dealId: reminders.dealId })
    .from(reminders)
    .where(and(eq(reminders.leadId, lead.id), eq(reminders.status, 'open')));
  const keys = await tx
    .select({ k: reminders.dedupeKey })
    .from(reminders)
    .where(and(eq(reminders.leadId, lead.id), like(reminders.dedupeKey, 'rule:%')));
  const plan = planFollowups({
    event: fe,
    rules,
    open,
    existingKeys: new Set(keys.flatMap((x) => (x.k ? [x.k] : []))),
    calendar: await businessCalendar(tx),
    replay: opts.replay,
    skipRuleIds: opts.skipRuleIds,
    skipFirstContact: opts.skipFirstContact,
  });

  if (plan.cancel.length)
    await tx
      .update(reminders)
      .set({ status: 'canceled', syncStatus: 'pending' })
      .where(inArray(reminders.id, plan.cancel));

  if (!plan.create.length) return [];

  const created = await tx
    .insert(reminders)
    .values(
      plan.create.map((p) => ({
        leadId: lead.id,
        dealId: fe.dealId,
        title: p.title,
        dueAt: p.dueAt,
        source: 'rule' as const,
        ruleId: p.ruleId,
        dedupeKey: p.dedupeKey,
      })),
    )
    .onConflictDoNothing({ target: reminders.dedupeKey })
    .returning({ id: reminders.id });

  return created.map((c) => c.id);
}
