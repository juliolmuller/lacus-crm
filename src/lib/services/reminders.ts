import { and, asc, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { spDateTime, spYmd } from '@/lib/followups/business-days';
import { snoozeDue, type SnoozePreset } from '@/lib/followups/snooze';
import { renderTemplate, templateValues } from '@/lib/followups/templates';
import { recordedAtFor } from '@/lib/history-date';
import { whatsappUrl } from '@/lib/leads/links';
import { cadence } from '@/lib/validation/followups';
import { type ReminderMessage } from '@/lib/validation/reminder-message';

import { getSetting } from './followup-settings';
import { type InteractionApply, type InteractionInput, logInteraction } from './interactions';
import { businessCalendar } from './rules';

const { reminders, leads, deals, followupRules, messageTemplates, niches, regions } = schema;

export class ReminderError extends Error {
  public constructor(
    public code: 'DO_NOT_CONTACT' | 'NOT_FOUND' | 'NOT_OPEN',
    message: string,
  ) {
    super(message);
  }
}

const pgMessage = (e: unknown): string =>
  String((e as { cause?: { message?: string } }).cause?.message ?? (e as Error).message);

const messageColumns = (m: null | ReminderMessage | undefined) => ({
  messageChannel: m?.channel ?? null,
  messageBody: m?.body ?? null,
  messageSubject: m?.subject ?? null,
  messageBcc: m?.bcc ?? null,
});

export interface ReminderInput {
  dealId?: null | string;
  dueAt: Date;
  durationMin?: number;
  leadId: string;
  /**
   * Ready-to-send message (already normalized by `reminderMessage`).
   */
  message?: null | ReminderMessage;
  notes?: null | string;
  source?: 'manual' | 'mcp';
  title: string;
}

export async function createReminder(db: Db, input: ReminderInput) {
  if (input.dealId) {
    // the reminders trigger forces lead_id = deals.lead_id: a deal of another lead would silently re-point the reminder
    const [d] = await db
      .select({ id: deals.id })
      .from(deals)
      .where(and(eq(deals.id, input.dealId), eq(deals.leadId, input.leadId)));

    if (!d) throw new ReminderError('NOT_FOUND', 'Negociação não encontrada para este lead.');
  }

  try {
    // savepoint: the trigger error does not abort the caller's transaction
    const [r] = await db.transaction((tx) =>
      tx
        .insert(reminders)
        .values({
          leadId: input.leadId,
          dealId: input.dealId ?? null,
          title: input.title.trim(),
          notes: input.notes ?? null,
          dueAt: input.dueAt,
          durationMin: input.durationMin ?? 15,
          source: input.source ?? 'manual',
          ...messageColumns(input.message),
        })
        .returning(),
    );

    return r!;
  } catch (e) {
    if (pgMessage(e).includes('LEAD_DO_NOT_CONTACT'))
      throw new ReminderError('DO_NOT_CONTACT', 'Este lead está marcado como Não contatar.');

    throw e;
  }
}

async function lockOpen(tx: Db, id: string) {
  const [r] = await tx.select().from(reminders).where(eq(reminders.id, id)).for('update');

  if (!r) throw new ReminderError('NOT_FOUND', 'Lembrete não encontrado.');

  if (r.status !== 'open') throw new ReminderError('NOT_OPEN', 'Este lembrete já foi encerrado.');

  return r;
}

export async function updateReminder(
  db: Db,
  id: string,
  patch: Partial<Pick<ReminderInput, 'dueAt' | 'durationMin' | 'message' | 'notes' | 'title'>>,
) {
  // `message`: undefined leaves the four columns alone, null clears them, an object replaces them
  const { message, ...rest } = patch;

  return db.transaction(async (tx) => {
    await lockOpen(tx, id);

    const [r] = await tx
      .update(reminders)
      .set({
        ...rest,
        ...(message === undefined ? {} : messageColumns(message)),
        syncStatus: 'pending',
        syncAttempts: 0,
        syncError: null,
      })
      .where(eq(reminders.id, id))
      .returning();

    return r!;
  });
}

export async function snoozeReminder(
  db: Db,
  id: string,
  to: { at: Date } | SnoozePreset,
  now = new Date(),
) {
  return db.transaction(async (tx) => {
    await lockOpen(tx, id);

    const dueAt = typeof to === 'object' ? to.at : snoozeDue(to, now, await businessCalendar(tx));
    const [r] = await tx
      .update(reminders)
      .set({
        dueAt,
        snoozeCount: sql`${reminders.snoozeCount} + 1`,
        syncStatus: 'pending',
        syncAttempts: 0,
        syncError: null,
      })
      .where(eq(reminders.id, id))
      .returning();

    return r!;
  });
}

export async function cancelReminder(db: Db, id: string): Promise<void> {
  return db.transaction(async (tx) => {
    await lockOpen(tx, id);
    await tx
      .update(reminders)
      .set({ status: 'canceled', syncStatus: 'pending', syncAttempts: 0, syncError: null })
      .where(eq(reminders.id, id));
  });
}

/**
 * Cadence step the reminder belongs to (`rule:{id}:step:{i}:anchor:…`).
 */
export const stepOf = (dedupeKey: null | string): { index: number; ruleId: number } | null => {
  const m = dedupeKey?.match(/^rule:(\d+):step:(\d+):/);

  return m ? { ruleId: Number(m[1]), index: Number(m[2]) } : null;
};

export interface CompletionSkips {
  skipFirstContact: boolean;
  skipRuleIds: number[];
}

/**
 * Rules an interaction recorded while completing a reminder must not start: the
 * reminder's own cadence step and, when it has a ready message, the generic
 * first-contact cadence. Shared by `completeReminder` and the job's replay.
 */
export const completionSkips = (reminder: {
  dedupeKey: null | string;
  messageChannel: null | string;
}): CompletionSkips => {
  const step = stepOf(reminder.dedupeKey);

  return {
    skipRuleIds: step ? [step.ruleId] : [],
    skipFirstContact: reminder.messageChannel !== null,
  };
};

/**
 * Completes the reminder (optionally recording an interaction with it). If it
 * was the last step of a cadence flagged with `suggestStatus` and the lead is
 * still without a reply, returns the suggestion. The interaction is the
 * execution of the reminder: it does not restart its step's cadence nor, for a
 * reminder with a ready message, start the first-contact cadence. The reminder
 * keeps a link to it (`completedByInteractionId`) so the job's replay applies
 * the same skips.
 *
 * `opts.completedAt` records a completion that happened earlier (default: now).
 * When it is more than `BACKDATE_TOLERANCE_MS` behind now, `recordedAt` stores
 * the real recording time. A given interaction without its own `occurredAt`
 * takes `completedAt` as its date.
 */
export async function completeReminder(
  db: Db,
  id: string,
  opts: {
    completedAt?: Date;
    effects?: InteractionApply;
    interaction?: Omit<InteractionInput, 'dealId' | 'leadId'>;
  } = {},
) {
  return db.transaction(async (tx) => {
    const r = await lockOpen(tx, id);
    const now = new Date();
    const completedAt = opts.completedAt ?? now;

    await tx
      .update(reminders)
      .set({
        status: 'done',
        completedAt,
        recordedAt: recordedAtFor(completedAt, now),
        syncStatus: 'pending',
        syncAttempts: 0,
        syncError: null,
      })
      .where(eq(reminders.id, id));

    const step = stepOf(r.dedupeKey);
    // the interaction is the execution of this reminder: it does not restart its step's cadence nor, with a ready message, start the first-contact cadence
    const logged = opts.interaction
      ? await logInteraction(
          tx,
          {
            ...opts.interaction,
            occurredAt: opts.interaction.occurredAt ?? opts.completedAt,
            leadId: r.leadId,
            dealId: r.dealId,
          },
          { ...completionSkips(r), effects: opts.effects },
        )
      : null;

    if (logged)
      await tx
        .update(reminders)
        .set({ completedByInteractionId: logged.interaction.id })
        .where(eq(reminders.id, id));

    let suggestion: { leadId: string; status: 'no_response' } | null = null;

    if (step) {
      const [rule] = await tx.select().from(followupRules).where(eq(followupRules.id, step.ruleId));
      const steps = cadence.safeParse(rule?.cadence);
      const [lead] = await tx.select().from(leads).where(eq(leads.id, r.leadId));

      if (
        steps.success
        && step.index === steps.data.length - 1
        && steps.data[step.index]?.suggestStatus === 'no_response'
        && lead?.contactStatus === 'contacted'
      )
        suggestion = { leadId: lead.id, status: 'no_response' };
    }

    return { reminderIds: logged?.reminderIds ?? [], suggestion };
  });
}

export type ReminderTab = 'done' | 'overdue' | 'today' | 'upcoming';

export const reminderRow = {
  id: reminders.id,
  leadId: reminders.leadId,
  dealId: reminders.dealId,
  title: reminders.title,
  notes: reminders.notes,
  dueAt: reminders.dueAt,
  durationMin: reminders.durationMin,
  status: reminders.status,
  source: reminders.source,
  syncStatus: reminders.syncStatus,
  syncError: reminders.syncError,
  dedupeKey: reminders.dedupeKey,
  completedAt: reminders.completedAt,
  recordedAt: reminders.recordedAt,
  messageChannel: reminders.messageChannel,
  messageBody: reminders.messageBody,
  messageSubject: reminders.messageSubject,
  messageBcc: reminders.messageBcc,
  leadName: leads.name,
  phone: leads.phoneE164,
  email: leads.email,
  hasWhatsapp: leads.hasWhatsapp,
  sessionUrl: leads.sessionUrl,
};
export type ReminderRow = Awaited<ReturnType<typeof listReminders>>['rows'][number];

/**
 * Overdue: due before now; Today: the rest of the day in São Paulo; Upcoming:
 * the following days.
 */
export async function listReminders(db: Db, tab: ReminderTab, now = new Date()) {
  const startTomorrow = spDateTime(
    new Date(Date.parse(`${spYmd(now)}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10),
    '00:00',
  );
  const where = {
    overdue: and(eq(reminders.status, 'open'), lt(reminders.dueAt, now)),
    today: and(
      eq(reminders.status, 'open'),
      gte(reminders.dueAt, now),
      lt(reminders.dueAt, startTomorrow),
    ),
    upcoming: and(eq(reminders.status, 'open'), gte(reminders.dueAt, startTomorrow)),
    done: eq(reminders.status, 'done'),
  }[tab];
  const rows = await db
    .select(reminderRow)
    .from(reminders)
    .innerJoin(leads, eq(leads.id, reminders.leadId))
    .where(where)
    .orderBy(tab === 'done' ? desc(reminders.completedAt) : asc(reminders.dueAt))
    .limit(tab === 'done' ? 50 : 200);
  const [c] = await db
    .select({
      overdue: sql<number>`count(*) filter (where ${reminders.dueAt} < ${now.toISOString()}::timestamptz)`,
      today: sql<number>`count(*) filter (where ${reminders.dueAt} >= ${now.toISOString()}::timestamptz and ${reminders.dueAt} < ${startTomorrow.toISOString()}::timestamptz)`,
    })
    .from(reminders)
    .where(eq(reminders.status, 'open'));

  return { rows, counts: { overdue: Number(c?.overdue ?? 0), today: Number(c?.today ?? 0) } };
}

/**
 * Next open due date per lead (funnel cards).
 */
export async function nextDueByLead(db: Db, leadIds: string[]): Promise<Map<string, Date>> {
  if (!leadIds.length) return new Map<string, Date>();

  const rows = await db
    .select({ leadId: reminders.leadId, due: sql<Date>`min(${reminders.dueAt})` })
    .from(reminders)
    .where(and(eq(reminders.status, 'open'), inArray(reminders.leadId, leadIds)))
    .groupBy(reminders.leadId);

  return new Map(rows.map((r) => [r.leadId, new Date(r.due)]));
}

/**
 * Ready-to-send message of each lead's next open reminder that has a WhatsApp
 * or e-mail one (funnel cards).
 */
export async function nextMessageByLead(
  db: Db,
  leadIds: string[],
): Promise<Map<string, ReminderMessage>> {
  if (!leadIds.length) return new Map<string, ReminderMessage>();

  const rows = await db
    .selectDistinctOn([reminders.leadId], {
      leadId: reminders.leadId,
      channel: reminders.messageChannel,
      body: reminders.messageBody,
      subject: reminders.messageSubject,
      bcc: reminders.messageBcc,
    })
    .from(reminders)
    .where(
      and(
        eq(reminders.status, 'open'),
        inArray(reminders.leadId, leadIds),
        inArray(reminders.messageChannel, ['whatsapp', 'email']),
      ),
    )
    .orderBy(reminders.leadId, asc(reminders.dueAt));
  const out = new Map<string, ReminderMessage>();

  for (const r of rows)
    if (r.channel && r.body)
      out.set(r.leadId, { channel: r.channel, body: r.body, subject: r.subject, bcc: r.bcc });

  return out;
}

/**
 * WhatsApp link of each reminder: if the cadence step has a template and the
 * message renders without missing variables, the text goes along (`?text=`);
 * otherwise, opens a blank conversation.
 */
export async function whatsappLinks(
  db: Db,
  rows: ReminderRow[],
  now = new Date(),
): Promise<Map<string, null | string>> {
  const out = new Map<string, null | string>();
  const withStep = rows.map((r) => ({ r, step: stepOf(r.dedupeKey) }));
  const ruleIds = [...new Set(withStep.flatMap((x) => (x.step ? [x.step.ruleId] : [])))];
  const rules = ruleIds.length
    ? await db.select().from(followupRules).where(inArray(followupRules.id, ruleIds))
    : [];
  const keyOf = (s: { index: number; ruleId: number } | null): string | undefined => {
    if (!s) return undefined;

    const c = cadence.safeParse(rules.find((x) => x.id === s.ruleId)?.cadence);

    return c.success ? c.data[s.index]?.templateKey : undefined;
  };
  const keys = [...new Set(withStep.flatMap((x) => keyOf(x.step) ?? []))];
  const templates = keys.length
    ? await db.select().from(messageTemplates).where(inArray(messageTemplates.key, keys))
    : [];
  const profile = templates.length ? await getSetting(db, 'owner_profile') : {};
  for (const { r, step } of withStep) {
    const base = whatsappUrl(r.phone);
    const tpl = templates.find((t) => t.key === keyOf(step));
    let url = base;

    if (base && tpl) {
      const [x] = await db
        .select({ lead: leads, niche: niches, region: regions })
        .from(leads)
        .innerJoin(niches, eq(niches.id, leads.nicheId))
        .innerJoin(regions, eq(regions.id, leads.regionId))
        .where(eq(leads.id, r.leadId));

      if (x) {
        const m = renderTemplate(tpl.body, templateValues(x.lead, x.niche, x.region, profile), now);

        if (!m.blocked) url = whatsappUrl(r.phone, m.text);
      }
    }

    out.set(r.id, url);
  }

  return out;
}
