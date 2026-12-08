import { and, eq, sql } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import {
  type InteractionEffects,
  interactionTarget,
  noEffects,
  previewInteractionEffects,
  syncedStatus,
} from '@/lib/funnel/status-sync';
import { recordedAtFor } from '@/lib/history-date';
import { type ContactStatus } from '@/lib/leads/labels';

import { advanceOpenDeal, openDealAndTarget } from './deals';
import { LeadError, setDoNotContact } from './leads';
import { applyRules } from './rules';

const { interactions, leads, deals } = schema;

export interface InteractionInput {
  body?: null | string;
  createdBy?: (typeof interactions.$inferInsert)['createdBy'];
  dealId?: null | string;
  direction: (typeof interactions.$inferInsert)['direction'];
  leadId: string;
  /**
   * Meeting scheduled: date (YYYY-MM-DD) that anchors "Preparar diagnóstico"
   */
  meetingOn?: string;
  occurredAt?: Date;
  outcome?: (typeof interactions.$inferInsert)['outcome'];
  /**
   * Asked to resume later: business days until the reminder (rule default: 20)
   */
  resumeInDays?: number;
  summary: string;
  templateId?: null | number;
  type: (typeof interactions.$inferInsert)['type'];
}

export interface InteractionApply {
  advanceDeal: boolean;
  syncStatus: boolean;
}

const channelLabel: Partial<Record<InteractionInput['type'], string>> = {
  whatsapp: 'WhatsApp',
  call: 'Ligação',
  email: 'E-mail',
  instagram_dm: 'Instagram',
  in_person: 'Presencial',
  meeting: 'Reunião',
};

function proposeFrom(
  { open, target }: Awaited<ReturnType<typeof openDealAndTarget>>,
  leadStatus: ContactStatus,
  type: string,
  direction: InteractionInput['direction'],
): InteractionEffects {
  return previewInteractionEffects({
    type,
    direction,
    leadStatus,
    openDeal: open ? { id: open.deal.id, stageId: open.deal.stageId, sort: open.sort } : null,
    target: target ? { id: target.id, sort: target.sort, leadStatus: target.leadStatus } : null,
  });
}

/**
 * Effects the interaction would propose, without writing anything (feeds the
 * `ask` mode confirmation dialog).
 */
export async function previewInteraction(
  db: Db,
  input: {
    direction: InteractionInput['direction'];
    leadId: string;
    type: InteractionInput['type'];
  },
): Promise<InteractionEffects> {
  const [lead] = await db.select().from(leads).where(eq(leads.id, input.leadId));

  if (!lead) throw new LeadError('NOT_FOUND', 'Lead não encontrado');

  const t = interactionTarget(input.type, input.direction);

  if (!t) return noEffects;

  const found = await openDealAndTarget(db, lead.id, t.stageKey);

  return proposeFrom(found, lead.contactStatus, input.type, input.direction);
}

/**
 * Records the interaction and applies the PLAN D3 effects, all in one
 * transaction:
 *
 * - Contact outbound: lead → Abordado (forward only), last contact and deal →
 *   Abordado;
 * - Inbound: lead → Respondeu (forward only) and deal → Em conversa;
 * - Opt_out outcome: "Não contatar" flow (SPEC 4.4). `note` and `system`
 *   (internal) change nothing.
 *
 * `opts.effects` chooses which effects to apply: `advanceDeal` moves the deal
 * and `syncStatus` changes the lead status (including the destination stage's).
 * Without the option, applies everything (D3). Interaction, last contact,
 * channel, "Não contatar" and rules always apply. Returns the proposed and the
 * applied effects.
 *
 * `occurredAt` can be in the past (an entry recorded later). When it is more
 * than `BACKDATE_TOLERANCE_MS` behind now, the real recording time is stored in
 * `recordedAt` (imports are never marked) and the follow-up rules never create
 * an already overdue reminder (see `planFollowups`).
 */
export async function logInteraction(
  db: Db,
  input: InteractionInput,
  opts: { effects?: InteractionApply; skipFirstContact?: boolean; skipRuleIds?: number[] } = {},
) {
  const effects = opts.effects ?? { advanceDeal: true, syncStatus: true };

  return db.transaction(async (tx) => {
    const [lead] = await tx.select().from(leads).where(eq(leads.id, input.leadId));

    if (!lead) throw new LeadError('NOT_FOUND', 'Lead não encontrado');

    // without a given deal, the interaction stays on the lead's open deal
    const dealId =
      input.dealId !== undefined
        ? input.dealId
        : ((
            await tx
              .select({ id: deals.id })
              .from(deals)
              .where(and(eq(deals.leadId, lead.id), eq(deals.status, 'open')))
          )[0]?.id ?? null);
    const now = new Date();
    const occurredAt = input.occurredAt ?? now;
    const [row] = await tx
      .insert(interactions)
      .values({
        leadId: lead.id,
        dealId,
        type: input.type,
        direction: input.direction,
        outcome: input.outcome ?? null,
        summary: input.summary,
        body: input.body ?? null,
        occurredAt,
        templateId: input.templateId ?? null,
        createdBy: input.createdBy ?? 'user',
        recordedAt: recordedAtFor(occurredAt, now, input.createdBy ?? 'user'),
      })
      .returning();

    const t = interactionTarget(input.type, input.direction);
    let proposed: InteractionEffects = noEffects;
    let applied: InteractionEffects = noEffects;

    if (t) {
      const found = await openDealAndTarget(tx, lead.id, t.stageKey);

      proposed = proposeFrom(found, lead.contactStatus, input.type, input.direction);

      const status = effects.syncStatus ? syncedStatus(lead.contactStatus, t.status) : null;
      let finalStatus = status ?? lead.contactStatus;

      if (input.direction === 'outbound')
        await tx
          .update(leads)
          .set({
            lastContactAt: sql`greatest(${leads.lastContactAt}, ${occurredAt.toISOString()}::timestamptz)`,
            channel: channelLabel[input.type] ?? lead.channel,
            ...(status ? { contactStatus: status, contactStatusChangedAt: new Date() } : {}),
          })
          .where(eq(leads.id, lead.id));
      else if (status)
        await tx
          .update(leads)
          .set({ contactStatus: status, contactStatusChangedAt: new Date() })
          .where(eq(leads.id, lead.id));

      let deal: InteractionEffects['deal'] = null;

      if (effects.advanceDeal) {
        const moved = await advanceOpenDeal(tx, found, {
          syncLeadStatus: effects.syncStatus,
        });

        if (moved) {
          deal = {
            dealId: moved.deal.id,
            fromStageId: moved.fromStageId,
            toStageId: moved.deal.stageId,
          };

          if (moved.leadStatus.applied) finalStatus = moved.leadStatus.applied.to;
        }
      }

      applied = {
        deal,
        leadStatus:
          finalStatus === lead.contactStatus ? null : { from: lead.contactStatus, to: finalStatus },
      };
    }

    if (input.outcome === 'opt_out' && !lead.doNotContact)
      await setDoNotContact(tx, lead.id, { reason: input.summary, optOut: true });

    const reminderIds = await applyRules(
      tx,
      {
        type: 'interaction_logged',
        interactionId: row!.id,
        leadId: lead.id,
        dealId,
        meetingOn: input.meetingOn,
        resumeInDays: input.resumeInDays,
      },
      { skipRuleIds: opts.skipRuleIds, skipFirstContact: opts.skipFirstContact, now },
    );

    return { interaction: row!, reminderIds, effects: { proposed, applied } };
  });
}
