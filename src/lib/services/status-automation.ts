import { inArray } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { type ContactStatus } from '@/lib/leads/labels';
import { type AutomationMode } from '@/lib/validation/settings';

import { getSetting, saveSetting } from './followup-settings';
import { type InteractionApply, type InteractionInput, previewInteraction } from './interactions';

const { dealStages } = schema;

export const getStatusAutomation = (db: Db) => getSetting(db, 'status_automation');

/**
 * Só `auto` aplica por conta própria. `ask` é decidido pelo diálogo da
 * interface, que passa a escolha do dono; sem escolha, `ask` não aplica nada.
 */
export const applies = (mode: AutomationMode): boolean => mode === 'auto';

type Direction = 'inbound' | 'internal' | 'outbound';

/**
 * Efeitos que a interface deve aplicar ao registrar uma interação. Com
 * `decision` (escolha explícita do dono no diálogo), ela vale mais que o modo.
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
 * "Não mostrar novamente": grava `auto` (aplicou) ou `off` (só registrou) no
 * modo da direção, sem tocar nas outras chaves.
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
 * "Não mostrar novamente" ao mover uma negociação: grava `auto` (atualizou o
 * status do lead) ou `off` (só moveu) em `stageLeadStatus`, sem tocar nas
 * outras chaves.
 */
export async function rememberStageLeadStatusMode(db: Db, apply: boolean): Promise<void> {
  const s = await getStatusAutomation(db);

  await saveSetting(db, 'status_automation', { ...s, stageLeadStatus: apply ? 'auto' : 'off' });
}

export interface InteractionPrompt {
  deal: { from: string; to: string } | null;
  leadStatus: { from: ContactStatus; to: ContactStatus } | null;
}

/**
 * Mudanças a confirmar no modo `ask`; null quando não há diálogo (outro modo,
 * interação interna ou nada a mudar).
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
    const name = (id: number): string => rows.find((r) => r.id === id)?.name ?? 'etapa anterior';

    deal = { from: name(fromStageId), to: name(toStageId) };
  }

  return { deal, leadStatus: fx.leadStatus };
}

/**
 * Se entrar numa etapa deve mudar o status do lead (mover na interface).
 */
export async function stageLeadStatusFor(db: Db): Promise<boolean> {
  return applies((await getStatusAutomation(db)).stageLeadStatus);
}
