import { type Db } from '@/lib/db';
import { type AutomationMode } from '@/lib/validation/settings';

import { getSetting } from './followup-settings';
import { type InteractionApply } from './interactions';

export const getStatusAutomation = (db: Db) => getSetting(db, 'status_automation');

/**
 * Só `auto` aplica; `ask` se comporta como `off` até o diálogo existir (#33).
 */
export const applies = (mode: AutomationMode): boolean => mode === 'auto';

/**
 * Efeitos que a interface deve aplicar ao registrar uma interação.
 */
export async function interactionEffectsFor(
  db: Db,
  direction: 'inbound' | 'internal' | 'outbound',
): Promise<InteractionApply> {
  if (direction === 'internal') return { advanceDeal: false, syncStatus: false };

  const s = await getStatusAutomation(db);
  const on = applies(direction === 'outbound' ? s.interactionOutbound : s.interactionInbound);

  return { advanceDeal: on, syncStatus: on };
}

/**
 * Se entrar numa etapa deve mudar o status do lead (mover na interface).
 */
export async function stageLeadStatusFor(db: Db): Promise<boolean> {
  return applies((await getStatusAutomation(db)).stageLeadStatus);
}
