import { type z } from 'zod';

import { type cadenceStep, type cancelOn } from '@/lib/validation/followups';

import { addBusinessDays, type BusinessCalendar, spDateTime, spYmd } from './business-days';

type Step = z.infer<typeof cadenceStep>;
type CancelOn = z.infer<typeof cancelOn>;

export interface RuleRow {
  cadence: Step[];
  cancelOn: CancelOn;
  id: number;
  interactionDirection: null | string;
  interactionOutcome: null | string;
  interactionType: null | string;
  stageId: null | number;
  trigger: 'deal_created' | 'deal_stage_entered' | 'interaction_logged';
}

export type FollowupEvent =
  | {
      /**
       * DealStageHistoryId (or the deal id, if there is none)
       */
      anchor: string;
      at: Date;
      dealId: string;
      kind: 'deal_created' | 'deal_stage_entered';
      now?: Date;
      stageId: number;
    }
  | {
      anchor: string;
      at: Date;
      /**
       * The interaction was recorded later than it happened (`recorded_at` is
       * set): cadences never create already overdue reminders for it.
       */
      backdated?: boolean;
      dealId: null | string;
      direction: string;
      kind: 'interaction_logged';
      /**
       * Lead status after the interaction's effects.
       */
      leadStatus: string;
      /**
       * Meeting date (YYYY-MM-DD): anchor of the negative offsets.
       */
      meetingOn?: string;
      /**
       * Current instant (`at` can be retroactive); reminders do not become due
       * before it.
       */
      now?: Date;
      outcome: null | string;
      /**
       * Replaces the offset of the single-step rule (e.g. "resume in N business
       * days")
       */
      resumeInDays?: number;
      type: string;
    };

export interface OpenReminder {
  dealId: null | string;
  id: string;
  ruleId: null | number;
}

export interface PlannedReminder {
  dedupeKey: string;
  dueAt: Date;
  ruleId: number;
  stepIndex: number;
  templateKey?: string;
  title: string;
}

export interface Plan {
  cancel: string[];
  create: PlannedReminder[];
}

const NOT_CONTACT = ['note', 'system'];
// Types that have their own rule; the generic "no reply" rule does not apply to them.
const OWN_CADENCE_TYPES = ['proposal', 'meeting'];
// Outcomes that already are a reply: it makes no sense to chase "no reply".
const SILENT_OUTCOMES = [null, 'no_answer'];

/**
 * Generic 1st contact rule: outbound, with no type or outcome (SPEC 11,
 * primeira linha).
 */
const isFirstContact = (r: RuleRow): boolean =>
  r.interactionDirection === 'outbound' && !r.interactionType && !r.interactionOutcome;

export function ruleMatches(r: RuleRow, e: FollowupEvent): boolean {
  if (r.trigger !== e.kind) return false;

  if (e.kind !== 'interaction_logged') return r.stageId === null || r.stageId === e.stageId;

  if (NOT_CONTACT.includes(e.type)) return false;

  if (r.interactionType && r.interactionType !== e.type) return false;

  if (r.interactionDirection && r.interactionDirection !== e.direction) return false;

  if (r.interactionOutcome && r.interactionOutcome !== e.outcome) return false;

  if (isFirstContact(r))
    return (
      !OWN_CADENCE_TYPES.includes(e.type)
      && SILENT_OUTCOMES.includes(e.outcome)
      && ['contacted', 'no_response'].includes(e.leadStatus)
    );

  return true;
}

/**
 * Plans (without touching the database) the reminders to create and to cancel
 * for an event. `open`: the lead's open reminders, of any origin (manual, MCP,
 * rule, stalled deal); `existingKeys`: `dedupe_key`s already stored (any
 * status). On `interaction_logged`, after `cancel_on`, if any open reminder
 * remains, nothing is created (#53); replay follows the same rule. `replay`
 * (the job that reapplies recent events): only creates, never cancels.
 *
 * Cadences anchor on the event's `at`. For a backdated `interaction_logged`
 * (`backdated`, set from the interaction's `recorded_at`), steps whose due date
 * is already past collapse into the last one, created due now; the collapse is
 * computed before the `existingKeys` filter, so replay never recreates the
 * dropped steps. Otherwise a negative offset that falls in the past is due now.
 * The flag comes from the stored marker, not from `now - at`, because the
 * replay job reapplies ordinary interactions hours after they happened.
 */
export function planFollowups(args: {
  calendar?: BusinessCalendar;
  event: FollowupEvent;
  existingKeys: Set<string>;
  open: OpenReminder[];
  replay?: boolean;
  rules: RuleRow[];
  /**
   * The interaction executes a reminder with a ready message: the generic
   * first-contact rule does not start.
   */
  skipFirstContact?: boolean;
  /**
   * Rules that do not re-anchor on this event (the interaction is the execution
   * of one of those rules' steps)
   */
  skipRuleIds?: number[];
}): Plan {
  const {
    event,
    rules,
    open,
    existingKeys,
    calendar,
    replay,
    skipFirstContact = false,
    skipRuleIds = [],
  } = args;
  const byId = new Map(rules.map((r) => [r.id, r]));
  const cancel = new Set<string>();

  if (!replay) {
    for (const o of open) {
      const c = o.ruleId ? byId.get(o.ruleId)?.cancelOn : undefined;

      if (!c) continue;

      const inbound =
        event.kind === 'interaction_logged'
        && event.direction === 'inbound'
        && !NOT_CONTACT.includes(event.type);
      const stageLeft =
        event.kind === 'deal_stage_entered' && o.dealId !== null && o.dealId === event.dealId;

      if ((c.inboundInteraction && inbound) || (c.stageLeft && stageLeft)) cancel.add(o.id);
    }
  }

  // interaction with an open reminder (of any origin) after cancel_on: creates nothing (#53)
  if (event.kind === 'interaction_logged' && open.some((o) => !cancel.has(o.id)))
    return { create: [], cancel: [...cancel] };

  const create: PlannedReminder[] = [];
  for (const rule of rules.filter(
    (r) =>
      !skipRuleIds.includes(r.id)
      && !(skipFirstContact && isFirstContact(r))
      && ruleMatches(r, event),
  )) {
    const floor = event.now ?? event.at;
    const backdated = event.kind === 'interaction_logged' && event.backdated === true;
    const today = spYmd(event.at);
    const base = event.kind === 'interaction_logged' ? (event.meetingOn ?? today) : today;
    // due dates of every step, before the `existingKeys` filter, so replay never brings back a dropped step
    const steps = rule.cadence.map((step, i) => {
      const resume =
        event.kind === 'interaction_logged' && rule.cadence.length === 1
          ? event.resumeInDays
          : null;
      const offset = resume ?? step.offsetBusinessDays;
      const due = spDateTime(addBusinessDays(base, offset, calendar), step.time);

      return {
        i,
        step,
        offset,
        due,
        dedupeKey: `rule:${rule.id}:step:${i}:anchor:${event.anchor}`,
      };
    });
    // a backdated interaction is history: of the steps already in the past, only the last one is
    // created (due now), so the cadence never stacks overdue reminders; future steps keep their dates
    const lastPast = backdated ? steps.findLast((x) => x.due < floor)?.i : undefined;
    const planned: PlannedReminder[] = [];

    for (const { i, step, offset, due, dedupeKey } of steps) {
      if (existingKeys.has(dedupeKey)) continue;

      if (backdated && due < floor && i !== lastPast) continue;

      planned.push({
        ruleId: rule.id,
        stepIndex: i,
        dedupeKey,
        title: step.title,
        // a negative offset (before a date) close to today can fall in the past: due now
        dueAt: due < floor && (backdated || offset < 0) ? floor : due,
        templateKey: step.templateKey,
      });
    }

    // deal events: a new anchor of the same rule replaces the previous cadence
    if (planned.length && !replay && event.kind !== 'interaction_logged')
      for (const o of open) if (o.ruleId === rule.id) cancel.add(o.id);

    create.push(...planned);
  }

  return { create, cancel: [...cancel] };
}
