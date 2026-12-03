import { and, eq } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { type StatusChange, syncedStatus } from '@/lib/funnel/status-sync';

import { audit } from './audit';
import { moveDeal } from './deals';
import { logInteraction } from './interactions';
import { type LeadValues, updateLead } from './leads';

const { dealStages, deals, leads } = schema;

export interface DiagnosisInput {
  actor: string;
  /**
   * Leva a negociação aberta de "A diagnosticar" para "A abordar"
   */
  advance: boolean;
  /**
   * Texto completo do diagnóstico e do plano; vira nota interna na linha do
   * tempo.
   */
  diagnosis?: string;
  leadId: string;
  /**
   * Com a negociação movida, o status do lead acompanha a etapa de destino.
   */
  syncLeadStatus: boolean;
  values: LeadValues;
}

export interface DealMoveReport {
  dealId: null | string;
  moved: boolean;
  reason?: string;
  /**
   * A negociação estava elegível, mas `advance` está desligado.
   */
  suggested: boolean;
}

interface StatusReport {
  applied: null | StatusChange;
  proposed: null | StatusChange;
}

/**
 * Salva o diagnóstico de um lead de uma vez só: grava os campos confirmados,
 * registra o texto como nota interna e, com `advance`, move a negociação aberta
 * de "A diagnosticar" para "A abordar". O status do lead só acompanha a etapa
 * com `syncLeadStatus`. Sem `advance`, informa em `dealMoved.suggested` e em
 * `leadStatus.proposed` o que mudaria. Tudo na mesma transação.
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
        suggested: dealMoved.suggested,
      },
      entity: 'lead',
      entityId: input.leadId,
    });

    return {
      dealMoved,
      interactionId: note?.interaction.id ?? null,
      lead: reread!,
      leadStatus,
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

  if (open.stage !== 'to_diagnose')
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
