import { inArray } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { type ContactStatus } from '@/lib/leads/labels';
import { type AutomationMode } from '@/lib/validation/settings';

import { getSetting, saveSetting } from './followup-settings';
import { type InteractionApply, type InteractionInput, previewInteraction } from './interactions';

const { dealStages } = schema;

export const getStatusAutomation = (db: Db) => getSetting(db, 'status_automation');

/**
 * Only `auto` applies on its own. `ask` is decided by the interface dialog,
 * which passes the owner's choice; without a choice, `ask` applies nothing.
 */
export const applies = (mode: AutomationMode): boolean => mode === 'auto';

type Direction = 'inbound' | 'internal' | 'outbound';

/**
 * Effects the interface must apply when recording an interaction. With
 * `decision` (the owner's explicit choice in the dialog), it takes precedence
 * over the mode.
 */
export async function interactionEffectsFor(
  db: Db,
  direction: Direction,
  decision?: { apply: boolean },
): Promise<InteractionApply> {
  if (direction === 'internal') return { advanceDeal: false, syncStatus: false };

  if (decision) return { advanceDeal: decision.apply, syncStatus: decision.apply };

  const s = await getStatusAutomation(db);
  const on = applies(direction === 'outbound' ? s.interactionOutbound : s.interactionInbound);

  return { advanceDeal: on, syncStatus: on };
}

/**
 * "Não mostrar novamente": writes `auto` (applied) or `off` (only recorded) in
 * the mode of the direction, without touching the other keys.
 */
export async function rememberInteractionMode(
  db: Db,
  direction: 'inbound' | 'outbound',
  apply: boolean,
): Promise<void> {
  const s = await getStatusAutomation(db);
  const mode: AutomationMode = apply ? 'auto' : 'off';

  await saveSetting(db, 'status_automation', {
    ...s,
    ...(direction === 'outbound' ? { interactionOutbound: mode } : { interactionInbound: mode }),
  });
}

/**
 * "Não mostrar novamente" when moving a deal: writes `auto` (updated the lead
 * status) or `off` (only moved) in `stageLeadStatus`, without touching the
 * outras chaves.
 */
export async function rememberStageLeadStatusMode(db: Db, apply: boolean): Promise<void> {
  const s = await getStatusAutomation(db);

  await saveSetting(db, 'status_automation', { ...s, stageLeadStatus: apply ? 'auto' : 'off' });
}

export interface InteractionPrompt {
  /**
   * Stage names; null when the stage no longer exists.
   */
  deal: { from: null | string; to: null | string } | null;
  leadStatus: { from: ContactStatus; to: ContactStatus } | null;
}

/**
 * Changes to confirm in `ask` mode; null when there is no dialog (other mode,
 * internal interaction or nothing to change).
 */
export async function interactionPrompt(
  db: Db,
  input: { direction: Direction; leadId: string; type: InteractionInput['type'] },
): Promise<InteractionPrompt | null> {
  if (input.direction === 'internal') return null;

  const s = await getStatusAutomation(db);
  const mode = input.direction === 'outbound' ? s.interactionOutbound : s.interactionInbound;

  if (mode !== 'ask') return null;

  const fx = await previewInteraction(db, input);

  if (!fx.deal && !fx.leadStatus) return null;

  let deal: InteractionPrompt['deal'] = null;

  if (fx.deal) {
    const { fromStageId, toStageId } = fx.deal;
    const rows = await db
      .select({ id: dealStages.id, name: dealStages.name })
      .from(dealStages)
      .where(inArray(dealStages.id, [fromStageId, toStageId]));
    const name = (id: number): null | string => rows.find((r) => r.id === id)?.name ?? null;

    deal = { from: name(fromStageId), to: name(toStageId) };
  }

  return { deal, leadStatus: fx.leadStatus };
}
