import { type ContactStatus } from '@/lib/leads/labels';

/**
 * PLAN D3: order in which the status only moves forward.
 */
const ORDER: ContactStatus[] = [
  'new',
  'to_contact',
  'contacted',
  'no_response',
  'replied',
  'negotiating',
  'client',
];
/**
 * Always applied, in any order.
 */
const ALWAYS: ContactStatus[] = ['lost', 'client', 'discarded'];

/**
 * Status the lead must have on entering a stage whose `lead_status` is
 * `target`; null = no change. `force` (reopening a closed deal): the status
 * goes back to the stage's even if it moves backward.
 */
export function syncedStatus(
  current: ContactStatus,
  target: ContactStatus | null,
  force = false,
): ContactStatus | null {
  if (!target || target === current) return null;

  if (ALWAYS.includes(target) || force) return target;

  const [from, to] = [ORDER.indexOf(current), ORDER.indexOf(target)];

  return from >= 0 && to > from ? target : null;
}

/**
 * Key of the "A diagnosticar" stage, the default one for new deals.
 */
export const DIAGNOSE_STAGE_KEY = 'to_diagnose';

/**
 * Status a stage sets on entry. "A diagnosticar" sets none (#128), except when
 * reopening a closed deal (`force`), so a lost/won lead does not keep an open
 * deal.
 */
export function stageEntryStatus(
  stage: { key: string; leadStatus: ContactStatus | null },
  force = false,
): ContactStatus | null {
  return stage.key === DIAGNOSE_STAGE_KEY && !force ? null : stage.leadStatus;
}

export interface DealMove {
  dealId: string;
  fromStageId: number;
  toStageId: number;
}
export interface StatusChange {
  from: ContactStatus;
  to: ContactStatus;
}
export interface InteractionEffects {
  deal: DealMove | null;
  leadStatus: null | StatusChange;
}
export const noEffects: InteractionEffects = Object.freeze({ deal: null, leadStatus: null });

type Direction = 'inbound' | 'internal' | 'outbound';

/**
 * Target of an interaction (PLAN D3); null for note, system and internal ones.
 */
export function interactionTarget(
  type: string,
  direction: Direction,
): { stageKey: 'contacted' | 'talking'; status: 'contacted' | 'replied' } | null {
  if (type === 'note' || type === 'system') return null;

  if (direction === 'outbound') return { stageKey: 'contacted', status: 'contacted' };

  if (direction === 'inbound') return { stageKey: 'talking', status: 'replied' };

  return null;
}

/**
 * Effects proposed by an interaction, without touching the database.
 */
export function previewInteractionEffects(input: {
  direction: Direction;
  leadStatus: ContactStatus;
  openDeal: { id: string; sort: number; stageId: number } | null;
  target: { id: number; leadStatus: ContactStatus | null; sort: number } | null;
  type: string;
}): InteractionEffects {
  const t = interactionTarget(input.type, input.direction);

  if (!t) return noEffects;

  const { openDeal, target } = input;
  const move = openDeal && target && openDeal.sort < target.sort ? { openDeal, target } : null;
  const s1 = syncedStatus(input.leadStatus, t.status) ?? input.leadStatus;
  const s2 = move ? (syncedStatus(s1, move.target.leadStatus) ?? s1) : s1;

  return {
    deal: move
      ? {
          dealId: move.openDeal.id,
          fromStageId: move.openDeal.stageId,
          toStageId: move.target.id,
        }
      : null,
    leadStatus: s2 === input.leadStatus ? null : { from: input.leadStatus, to: s2 },
  };
}

export const lossReasons = [
  'Sem orçamento',
  'Já tem fornecedor',
  'Sem interesse',
  'Sem resposta',
  'Timing',
  'Não contatar',
  'Outro',
] as const;
export const DNC_REASON = 'Não contatar';

/**
 * Stage color tokens (globals.css).
 */
export const stageColors = [
  'stage-1',
  'stage-2',
  'stage-3',
  'stage-4',
  'stage-5',
  'stage-6',
  'stage-won',
  'stage-lost',
] as const;
