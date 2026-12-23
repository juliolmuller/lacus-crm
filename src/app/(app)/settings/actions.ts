'use server';

import { cookies } from 'next/headers';
import { z, ZodError } from 'zod';

import { fail, type Failure, invalid, type Overrides, type Result } from '@/lib/action-result';
import { requireOwner } from '@/lib/auth/dal';
import { SCOPES } from '@/lib/auth/mcp-resources';
import { getDb } from '@/lib/db';
import { syncContext } from '@/lib/google/context';
import { revokeGoogleToken } from '@/lib/google/oauth';
import { LOCALE_COOKIE, LOCALE_MAX_AGE, LOCALES } from '@/lib/i18n/config';
import { getMessages } from '@/lib/i18n/server';
import { disconnectGoogle, resyncAll } from '@/lib/services/calendar-sync';
import { revokeConnector } from '@/lib/services/connectors';
import {
  deleteRule,
  deleteTemplate,
  ruleInput,
  saveRule,
  saveSetting,
  saveTemplate,
  templateInput,
} from '@/lib/services/followup-settings';
import { recomputeAllScores } from '@/lib/services/leads';
import { previewBandChanges, saveScoreSettings } from '@/lib/services/score-settings';
import {
  archiveStage,
  createStage,
  reorderStages,
  stageInput,
  updateStage,
} from '@/lib/services/stages';
import { createToken, revokeToken } from '@/lib/services/tokens';
import { scoreThresholds, scoreWeights } from '@/lib/validation/settings';

export async function saveStageAction(id: null | number, input: unknown): Promise<Result> {
  await requireOwner();

  const p = stageInput.safeParse(input);

  if (!p.success) return invalid(p.error, (v) => ({ 'name:too_small': v.stageName }));

  try {
    if (id) await updateStage(getDb(), id, p.data);
    else await createStage(getDb(), p.data);

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function archiveStageAction(id: number, archived: boolean): Promise<Result> {
  await requireOwner();

  try {
    await archiveStage(getDb(), id, archived);

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function reorderStagesAction(ids: number[]): Promise<Result> {
  await requireOwner();

  try {
    await reorderStages(getDb(), ids);

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const zerr = async (e: unknown, overrides?: Overrides): Promise<Failure> =>
  e instanceof ZodError ? invalid(e, overrides) : fail(e);

export async function saveRuleAction(id: null | number, input: unknown): Promise<Result> {
  await requireOwner();

  try {
    await saveRule(getDb(), id, ruleInput.parse(input));

    return { ok: true };
  } catch (e) {
    return zerr(e, (v) => ({
      'name': v.ruleName,
      'cadence.*.time': v.stepTime,
      'cadence.*.title': v.stepTitle,
    }));
  }
}

export async function deleteRuleAction(id: number): Promise<Result> {
  await requireOwner();

  try {
    await deleteRule(getDb(), id);

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function saveTemplateAction(id: null | number, input: unknown): Promise<Result> {
  await requireOwner();

  try {
    await saveTemplate(getDb(), id, templateInput.parse(input));

    return { ok: true };
  } catch (e) {
    // repeated key
    if (String((e as { cause?: { code?: string } }).cause?.code) === '23505')
      return { ok: false, error: (await getMessages()).validation.templateKeyTaken };

    return zerr(e, (v) => ({
      key: v.templateKey,
      name: v.templateName,
      body: v.templateBody,
    }));
  }
}

export async function deleteTemplateAction(id: number): Promise<Result> {
  await requireOwner();

  try {
    await deleteTemplate(getDb(), id);

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function saveProfileAction(input: unknown): Promise<Result> {
  await requireOwner();

  try {
    await saveSetting(getDb(), 'owner_profile', input);

    return { ok: true };
  } catch (e) {
    return zerr(e, (v) => ({ portfolioUrl: v.portfolioUrl }));
  }
}

export async function saveStatusAutomationAction(input: unknown): Promise<Result> {
  await requireOwner();

  try {
    await saveSetting(getDb(), 'status_automation', input);

    return { ok: true };
  } catch (e) {
    return zerr(e);
  }
}

export async function saveCalendarDefaultsAction(minutes: number[]): Promise<Result> {
  await requireOwner();

  try {
    await saveSetting(getDb(), 'calendar_defaults', { popupReminderMinutes: minutes });

    return { ok: true };
  } catch (e) {
    return zerr(e);
  }
}

export async function disconnectGoogleAction(): Promise<Result> {
  await requireOwner();

  try {
    const ctx = syncContext();

    await disconnectGoogle(getDb(), revokeGoogleToken, ctx.keys);

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function resyncGoogleAction(): Promise<
  Result<{ deleted: number; errors: number; synced: number }>
> {
  await requireOwner();

  try {
    const s = await resyncAll(getDb(), syncContext());

    return { ok: true, synced: s.synced, deleted: s.deleted, errors: s.errors };
  } catch (e) {
    return fail(e);
  }
}

const tokenInput = z.object({
  name: z.string().trim().min(1).max(80),
  scopes: z.array(z.enum(SCOPES)).min(1),
  expiresInDays: z.number().int().min(1).max(3650).nullable(),
});

/**
 * Returns the full token this once only; only the hash stays in the database.
 */
export async function createTokenAction(input: unknown): Promise<Result<{ token: string }>> {
  await requireOwner();

  try {
    const p = tokenInput.parse(input);
    const { token } = await createToken(getDb(), {
      name: p.name,
      scopes: p.scopes,
      expiresAt: p.expiresInDays ? new Date(Date.now() + p.expiresInDays * 86_400_000) : null,
    });

    return { ok: true, token };
  } catch (e) {
    return zerr(e, (v) => ({ 'name:too_small': v.tokenName, 'scopes:too_small': v.tokenScopes }));
  }
}

export async function revokeTokenAction(id: string): Promise<Result> {
  await requireOwner();

  try {
    await revokeToken(getDb(), id);

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function revokeConnectorAction(clientId: string): Promise<Result> {
  await requireOwner();

  try {
    await revokeConnector(getDb(), clientId);

    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const scoreInput = z.object({ weights: scoreWeights, thresholds: scoreThresholds });

export async function previewScoreAction(
  input: unknown,
): Promise<Result<{ changed: number; total: number }>> {
  await requireOwner();

  const p = scoreInput.safeParse(input);

  if (!p.success) return { ok: false, error: (await getMessages()).validation.invalidValues };

  try {
    return { ok: true, ...(await previewBandChanges(getDb(), p.data)) };
  } catch (e) {
    return fail(e);
  }
}

export async function saveScoreAction(input: unknown): Promise<Result> {
  await requireOwner();

  try {
    await saveScoreSettings(getDb(), scoreInput.parse(input));

    return { ok: true };
  } catch (e) {
    return zerr(e);
  }
}

/**
 * Recomputes the score of all leads (batches of 500 per transaction).
 */
export async function recomputeScoresAction(): Promise<Result<{ changed: number }>> {
  await requireOwner();

  try {
    return { ok: true, changed: await recomputeAllScores(getDb()) };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Language of the interface. Not `httpOnly`: the offline page and the script in
 * the document head read it without a server.
 */
export async function setLocaleAction(input: unknown): Promise<Result> {
  await requireOwner();

  const p = z.enum(LOCALES).safeParse(input);

  if (!p.success) return invalid(p.error);

  (await cookies()).set(LOCALE_COOKIE, p.data, {
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    httpOnly: false,
    maxAge: LOCALE_MAX_AGE,
  });

  return { ok: true };
}
