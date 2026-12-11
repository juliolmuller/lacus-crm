'use server';

import { z } from 'zod';

import { fail, type Result } from '@/lib/action-result';
import { requireOwner } from '@/lib/auth/dal';
import { getDb } from '@/lib/db';
import { spYmd } from '@/lib/followups/business-days';
import { dealSnoozeUntil } from '@/lib/funnel/deal-snooze';
import { lossReasons, type StatusChange } from '@/lib/funnel/status-sync';
import { syncAfterResponse } from '@/lib/google/context';
import { parseContactDate, parseDate, parseNumber } from '@/lib/leads/csv';
import { snoozeDeal, unsnoozeDeal } from '@/lib/services/deal-snooze';
import {
  applyStageLeadStatus,
  createDeal,
  loseDeal,
  moveDeal,
  updateDeal,
  winDeal,
} from '@/lib/services/deals';
import { logInteraction } from '@/lib/services/interactions';
import {
  applies,
  getStatusAutomation,
  interactionEffectsFor,
  type InteractionPrompt,
  interactionPrompt,
  rememberInteractionMode,
  rememberStageLeadStatusMode,
} from '@/lib/services/status-automation';
import { interactionDecision } from '@/lib/validation/settings';

/**
 * "1.500,00" → "1500.00"; vazio → null.
 */
const money = (s: string): null | string => (s.trim() ? parseNumber(s).toFixed(2) : null);
const uuid = z.string().uuid();

/**
 * Date/number parse errors (message already in pt-BR) go to the user; the rest
 * goes to the log.
 */
const formError = (e: unknown): { error: string; ok: false } =>
  e instanceof Error && /inválid|inexistente/.test(e.message)
    ? { ok: false as const, error: e.message }
    : fail(e);

const moveSchema = z.object({
  dealId: uuid,
  stageId: z.number().int(),
  prevId: uuid.nullable(),
  nextId: uuid.nullable(),
});

export async function moveDealAction(
  input: unknown,
): Promise<Result<{ leadStatus: null | StatusChange; reminders: number }>> {
  await requireOwner();

  const p = moveSchema.safeParse(input);

  if (!p.success) return { ok: false, error: 'Movimento inválido' };

  try {
    const db = getDb();
    const mode = (await getStatusAutomation(db)).stageLeadStatus;
    const r = await moveDeal(db, { ...p.data, syncLeadStatus: applies(mode) });

    syncAfterResponse();

    return {
      ok: true,
      reminders: r.reminderIds.length,
      leadStatus:
        mode === 'ask' && r.leadStatus.proposed && !r.leadStatus.applied
          ? r.leadStatus.proposed
          : null,
    };
  } catch (e) {
    return fail(e);
  }
}

const stageStatusSchema = z.object({
  dealId: uuid,
  stageId: z.number().int(),
  decision: interactionDecision,
});

/**
 * Response of the `ask` mode dialog when moving a deal: applies (or not) the
 * stage status to the lead and, with "não mostrar novamente", writes the mode,
 * all in the same transaction.
 */
export async function applyStageLeadStatusAction(
  input: unknown,
): Promise<Result<{ changed: boolean }>> {
  await requireOwner();

  const p = stageStatusSchema.safeParse(input);

  if (!p.success) return { ok: false, error: 'Dados inválidos' };

  const { dealId, stageId, decision } = p.data;

  try {
    const change = await getDb().transaction(async (tx) => {
      const c = decision.apply ? await applyStageLeadStatus(tx, { dealId, stageId }) : null;

      if (decision.remember) await rememberStageLeadStatusMode(tx, decision.apply);

      return c;
    });

    return { ok: true, changed: change !== null };
  } catch (e) {
    return fail(e);
  }
}

export async function winDealAction(dealId: string, value: string, date: string): Promise<Result> {
  await requireOwner();

  try {
    await winDeal(getDb(), {
      dealId: uuid.parse(dealId),
      value: money(value),
      wonAt: date ? parseContactDate(parseDate(date)) : undefined,
    });
    syncAfterResponse();

    return { ok: true };
  } catch (e) {
    return formError(e);
  }
}

export async function loseDealAction(
  dealId: string,
  reason: string,
  note: string,
): Promise<Result> {
  await requireOwner();

  const p = z
    .object({ dealId: uuid, reason: z.enum(lossReasons), note: z.string().max(500) })
    .safeParse({ dealId, reason, note });

  if (!p.success) return { ok: false, error: 'Escolha o motivo da perda' };

  try {
    await loseDeal(getDb(), p.data);
    syncAfterResponse();

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function createDealAction(leadId: string): Promise<Result<{ id: string }>> {
  await requireOwner();

  try {
    const d = await createDeal(getDb(), { leadId: uuid.parse(leadId), source: 'ui' });

    syncAfterResponse();

    return { ok: true, id: d.id };
  } catch (e) {
    return fail(e);
  }
}

export async function updateDealAction(id: string, fd: FormData): Promise<Result> {
  await requireOwner();

  const f = (k: string): string => String(fd.get(k) ?? '').trim();

  try {
    const probability = f('probability');

    await updateDeal(getDb(), uuid.parse(id), {
      title: f('title') || undefined,
      value: money(f('value')),
      probability: probability
        ? Math.min(100, Math.max(0, Math.round(parseNumber(probability))))
        : null,
      serviceType: f('serviceType') || null,
      expectedCloseOn: f('expectedCloseOn') ? parseDate(f('expectedCloseOn')) : null,
      notes: f('notes') || null,
    });

    return { ok: true };
  } catch (e) {
    return formError(e);
  }
}

const interactionSchema = z.object({
  leadId: uuid,
  type: z.enum([
    'whatsapp',
    'call',
    'email',
    'instagram_dm',
    'in_person',
    'meeting',
    'proposal',
    'note',
  ]),
  direction: z.enum(['outbound', 'inbound', 'internal']),
  outcome: z
    .enum([
      'no_answer',
      'replied',
      'interested',
      'not_interested',
      'asked_later',
      'meeting_set',
      'proposal_requested',
      'opt_out',
    ])
    .nullable(),
  summary: z.string().trim().min(1, 'Descreva a interação').max(300),
  body: z.string().trim().max(5000).nullable(),
  meetingOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  resumeInDays: z.number().int().min(1).max(250).optional(),
  decision: interactionDecision.optional(),
});

const previewSchema = interactionSchema.pick({ leadId: true, type: true, direction: true });

/**
 * Changes that the `ask` mode asks to confirm before recording (null = no
 * dialog). Read only.
 */
export async function previewInteractionAction(
  input: unknown,
): Promise<Result<{ prompt: InteractionPrompt | null }>> {
  await requireOwner();

  const p = previewSchema.safeParse(input);

  if (!p.success) return { ok: false, error: 'Dados inválidos' };

  try {
    return { ok: true, prompt: await interactionPrompt(getDb(), p.data) };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Quick interaction creation (lead drawer and deal page).
 */
export async function logInteractionAction(input: unknown): Promise<Result<{ reminders: number }>> {
  await requireOwner();

  const p = interactionSchema.safeParse(input);

  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? 'Dados inválidos' };

  try {
    const { decision, ...data } = p.data;
    const r = await getDb().transaction(async (tx) => {
      const out = await logInteraction(
        tx,
        { ...data, createdBy: 'user' },
        { effects: await interactionEffectsFor(tx, data.direction, decision) },
      );

      if (decision?.remember && data.direction !== 'internal')
        await rememberInteractionMode(tx, data.direction, decision.apply);

      return out;
    });

    syncAfterResponse();

    return { ok: true, reminders: r.reminderIds.length };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Postpones an open deal until `until` (São Paulo date, tomorrow to one year
 * ahead) and moves its open reminders. Returns how many moved.
 */
export async function snoozeDealAction(
  input: unknown,
): Promise<Result<{ remindersMoved: number; until: string }>> {
  await requireOwner();

  const p = z.object({ dealId: uuid, until: dealSnoozeUntil(spYmd(new Date())) }).safeParse(input);

  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? 'Dados inválidos' };

  try {
    const r = await snoozeDeal(getDb(), { ...p.data, actor: 'user' });

    syncAfterResponse(); // moved reminders are pending for Google Calendar

    return { ok: true, remindersMoved: r.remindersMoved, until: p.data.until };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Reactivates a postponed deal right away; reminders stay where they are.
 */
export async function unsnoozeDealAction(dealId: string): Promise<Result> {
  await requireOwner();

  if (!uuid.safeParse(dealId).success) return { ok: false, error: 'Dados inválidos' };

  try {
    await unsnoozeDeal(getDb(), { dealId, actor: 'user' });

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
