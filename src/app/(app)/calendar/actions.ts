'use server';

import { z } from 'zod';

import { fail, invalid, type Overrides, type Result } from '@/lib/action-result';
import { requireOwner } from '@/lib/auth/dal';
import { getDb } from '@/lib/db';
import { spDateTime } from '@/lib/followups/business-days';
import { snoozeDue, snoozePresets } from '@/lib/followups/snooze';
import { syncAfterResponse, syncContext } from '@/lib/google/context';
import { getMessages } from '@/lib/i18n/server';
import { interactionTypes, outcomeLabel } from '@/lib/leads/labels';
import { syncReminders } from '@/lib/services/calendar-sync';
import { updateLead } from '@/lib/services/leads';
import {
  cancelReminder,
  completeReminder,
  createReminder,
  snoozeReminder,
  updateReminder,
} from '@/lib/services/reminders';
import { businessCalendar } from '@/lib/services/rules';
import { interactionEffectsFor, rememberInteractionMode } from '@/lib/services/status-automation';
import { reminderMessage } from '@/lib/validation/reminder-message';
import { interactionDecision } from '@/lib/validation/settings';

const uuid = z.string().uuid();
// "2026-11-20T09:30" (datetime-local) is always São Paulo time
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
const when = z.union([z.enum(snoozePresets), z.object({ at: localDateTime })]);
type When = z.infer<typeof when>;

const toDate = async (w: When): Promise<Date> =>
  typeof w === 'string'
    ? snoozeDue(w, new Date(), await businessCalendar(getDb()))
    : spDateTime(w.at.slice(0, 10), w.at.slice(11, 16));

const reminderMessages: Overrides = (v) => ({
  'title:too_small': v.reminderTitle,
  'at': v.invalidDateTime,
  'when': v.invalidDateTime,
  'when.at': v.invalidDateTime,
  'message.body:too_small': v.messageBody,
  'message.body:too_big': v.messageTooLong,
  'message.subject:custom': v.messageSubject,
  'message.bcc:custom': v.messageBcc,
});

export async function createReminderAction(input: unknown): Promise<Result> {
  await requireOwner();

  const p = z
    .object({
      leadId: uuid,
      dealId: uuid.nullable().optional(),
      title: z.string().trim().min(2).max(200),
      notes: z.string().optional(),
      when,
      message: reminderMessage.nullable().optional(),
    })
    .safeParse(input);

  if (!p.success) return invalid(p.error, reminderMessages);

  try {
    await createReminder(getDb(), {
      leadId: p.data.leadId,
      dealId: p.data.dealId,
      title: p.data.title,
      notes: p.data.notes?.trim() || null,
      dueAt: await toDate(p.data.when),
      message: p.data.message,
    });
    syncAfterResponse();

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const interaction = z.object({
  type: z.enum(interactionTypes),
  direction: z.enum(['outbound', 'inbound', 'internal']),
  outcome: z.enum(Object.keys(outcomeLabel) as [keyof typeof outcomeLabel]).nullable(),
  summary: z.string().trim().min(2).max(300),
  body: z.string().trim().max(5000).nullable().optional(),
  meetingOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  resumeInDays: z.number().int().min(1).max(250).optional(),
});

export async function completeReminderAction(
  id: string,
  input: unknown,
): Promise<Result<{ created: number; suggestion: { leadId: string } | null }>> {
  await requireOwner();

  const p = z
    .object({ interaction: interaction.nullable(), decision: interactionDecision.optional() })
    .safeParse(input);

  if (!uuid.safeParse(id).success)
    return { ok: false, error: (await getMessages()).validation.invalid };

  if (!p.success)
    return invalid(p.error, (v) => ({ 'interaction.summary:too_small': v.summarizeInteraction }));

  try {
    const { decision } = p.data;
    const r = await getDb().transaction(async (tx) => {
      const out = await completeReminder(tx, id, {
        interaction: p.data.interaction ?? undefined,
        effects: p.data.interaction
          ? await interactionEffectsFor(tx, p.data.interaction.direction, decision)
          : undefined,
      });
      const dir = p.data.interaction?.direction;

      if (decision?.remember && dir && dir !== 'internal')
        await rememberInteractionMode(tx, dir, decision.apply);

      return out;
    });

    syncAfterResponse();

    return { ok: true, suggestion: r.suggestion, created: r.reminderIds.length };
  } catch (e) {
    return fail(e);
  }
}

export async function snoozeReminderAction(id: string, to: unknown): Promise<Result> {
  await requireOwner();

  const p = when.safeParse(to);

  if (!uuid.safeParse(id).success || !p.success)
    return { ok: false, error: (await getMessages()).validation.invalid };

  try {
    await snoozeReminder(
      getDb(),
      id,
      typeof p.data === 'string' ? p.data : { at: await toDate(p.data) },
    );
    syncAfterResponse();

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateReminderAction(id: string, input: unknown): Promise<Result> {
  await requireOwner();

  const p = z
    .object({
      title: z.string().trim().min(2).max(200),
      notes: z.string(),
      at: localDateTime,
      message: reminderMessage.nullable(),
    })
    .safeParse(input);

  if (!uuid.safeParse(id).success || !p.success)
    return p.success
      ? { ok: false, error: (await getMessages()).validation.invalid }
      : invalid(p.error, reminderMessages);

  try {
    await updateReminder(getDb(), id, {
      title: p.data.title,
      notes: p.data.notes.trim() || null,
      dueAt: await toDate({ at: p.data.at }),
      message: p.data.message,
    });
    syncAfterResponse();

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function cancelReminderAction(id: string): Promise<Result> {
  await requireOwner();

  try {
    await cancelReminder(getDb(), uuid.parse(id));
    syncAfterResponse();

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Suggestion after the 3rd follow-up without a reply (SPEC 11).
 */
export async function markNoResponseAction(leadId: string): Promise<Result> {
  await requireOwner();

  try {
    await updateLead(getDb(), uuid.parse(leadId), { contactStatus: 'no_response' });

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/**
 * "Tentar de novo" for the sync status: runs the outbox right away.
 */
export async function syncNowAction(): Promise<Result<{ errors: number; synced: number }>> {
  await requireOwner();

  try {
    const s = await syncReminders(getDb(), syncContext(), { mode: 'job' });

    return { ok: true, synced: s.synced + s.deleted, errors: s.errors };
  } catch (e) {
    return fail(e);
  }
}
