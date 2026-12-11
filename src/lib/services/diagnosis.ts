import { and, eq } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { DIAGNOSE_STAGE_KEY, type StatusChange, syncedStatus } from '@/lib/funnel/status-sync';
import { messageLinks } from '@/lib/leads/links';
import { type ReminderMessage } from '@/lib/validation/reminder-message';

import { audit } from './audit';
import { moveDeal } from './deals';
import { logInteraction } from './interactions';
import { type LeadValues, updateLead } from './leads';
import { createReminder } from './reminders';

const { dealStages, deals, leads } = schema;

export interface ApproachInput {
  dealId?: null | string;
  dueAt: Date;
  durationMin?: number;
  message?: null | ReminderMessage;
  notes?: null | string;
  title: string;
}

export interface DiagnosisInput {
  actor: string;
  /**
   * Takes the open deal from "A diagnosticar" to "A abordar"
   */
  advance: boolean;
  /**
   * Approach plan (usually three messages on three dates), created as regular
   * open reminders in the same transaction.
   */
  approaches?: ApproachInput[];
  /**
   * Full text of the diagnosis and the plan; becomes an internal note on the
   * tempo.
   */
  diagnosis?: string;
  leadId: string;
  /**
   * With the deal moved, the lead status follows the destination stage.
   */
  syncLeadStatus: boolean;
  values: LeadValues;
}

export interface DealMoveReport {
  dealId: null | string;
  moved: boolean;
  reason?: string;
  /**
   * The deal was eligible, but `advance` is off.
   */
  suggested: boolean;
}

interface StatusReport {
  applied: null | StatusChange;
  proposed: null | StatusChange;
}

/**
 * Saves a lead's diagnosis in one go: writes the confirmed fields, records the
 * text as an internal note and, with `advance`, moves the open deal from "A
 * diagnosticar" to "A abordar". The lead status only follows the stage with
 * `syncLeadStatus`. Without `advance`, reports in `dealMoved.suggested` and
 * `leadStatus.proposed` what would change. All in the same transaction.
 */
export async function saveDiagnosis(db: Db, input: DiagnosisInput) {
  return db.transaction(async (tx) => {
    const patched = await updateLead(tx, input.leadId, input.values);
    const note = input.diagnosis
      ? await logInteraction(
          tx,
          {
            body: input.diagnosis,
            createdBy: 'mcp',
            direction: 'internal',
            leadId: input.leadId,
            summary: 'Diagnóstico do lead',
            type: 'note',
          },
          { effects: { advanceDeal: false, syncStatus: false } },
        )
      : null;
    const approaches = [];
    const [openDeal] = input.approaches?.length
      ? await tx
          .select({ id: deals.id })
          .from(deals)
          .where(and(eq(deals.leadId, input.leadId), eq(deals.status, 'open')))
      : [];

    for (const a of input.approaches ?? []) {
      // linked to the open deal unless told otherwise, so snoozing the deal moves them
      approaches.push(
        await createReminder(tx, {
          ...a,
          dealId: a.dealId === undefined ? (openDeal?.id ?? null) : a.dealId,
          leadId: input.leadId,
          source: 'mcp',
        }),
      );
    }

    const { dealMoved, leadStatus } = await advanceToContact(tx, input, patched.contactStatus);
    const [reread] = leadStatus.applied
      ? await tx.select().from(leads).where(eq(leads.id, input.leadId))
      : [patched];

    await audit(tx, {
      action: 'save_diagnosis',
      actor: input.actor,
      diff: {
        dealMoved: dealMoved.moved,
        fields: Object.keys(input.values),
        leadStatusApplied: Boolean(leadStatus.applied),
        note: Boolean(note),
        reminders: approaches.length,
        suggested: dealMoved.suggested,
      },
      entity: 'lead',
      entityId: input.leadId,
    });

    for (const r of approaches)
      await audit(tx, {
        action: 'create',
        actor: input.actor,
        entity: 'reminder',
        entityId: r.id,
      });

    return {
      dealMoved,
      interactionId: note?.interaction.id ?? null,
      lead: reread!,
      leadStatus,
      reminders: approaches.map((r) => ({
        ...r,
        ...messageLinks(r, { phoneE164: patched.phoneE164, email: patched.email }),
      })),
    };
  });
}

async function advanceToContact(
  tx: Db,
  input: DiagnosisInput,
  currentStatus: StatusChange['from'],
): Promise<{ dealMoved: DealMoveReport; leadStatus: StatusReport }> {
  const skip = (
    dealMoved: DealMoveReport,
  ): { dealMoved: DealMoveReport; leadStatus: StatusReport } => ({
    dealMoved,
    leadStatus: { applied: null, proposed: null },
  });

  const [open] = await tx
    .select({ id: deals.id, stage: dealStages.key })
    .from(deals)
    .innerJoin(dealStages, eq(dealStages.id, deals.stageId))
    .where(and(eq(deals.leadId, input.leadId), eq(deals.status, 'open')));

  if (!open)
    return skip({
      dealId: null,
      moved: false,
      reason: 'o lead não tem negociação aberta',
      suggested: false,
    });

  if (open.stage !== DIAGNOSE_STAGE_KEY)
    return skip({
      dealId: open.id,
      moved: false,
      reason: `a negociação já está em "${open.stage}"`,
      suggested: false,
    });

  const [target] = await tx.select().from(dealStages).where(eq(dealStages.key, 'to_contact'));

  if (!target)
    return skip({
      dealId: open.id,
      moved: false,
      reason: 'etapa "A abordar" não existe',
      suggested: false,
    });

  if (!input.advance) {
    const to = syncedStatus(currentStatus, target.leadStatus);

    return {
      dealMoved: { dealId: open.id, moved: false, reason: 'advance desligado', suggested: true },
      leadStatus: { applied: null, proposed: to ? { from: currentStatus, to } : null },
    };
  }

  const moved = await moveDeal(tx, {
    dealId: open.id,
    source: 'mcp',
    stageId: target.id,
    syncLeadStatus: input.syncLeadStatus,
  });

  return {
    dealMoved: { dealId: open.id, moved: true, suggested: false },
    leadStatus: { applied: moved.leadStatus.applied, proposed: moved.leadStatus.proposed },
  };
}
