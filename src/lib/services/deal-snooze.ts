import { and, eq, inArray, lte, sql } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { spYmd } from '@/lib/followups/business-days';
import { validateSnoozeUntil } from '@/lib/funnel/deal-snooze';

import { audit } from './audit';
import { DealError, lockDeal } from './deals';

const { deals } = schema;

/**
 * Único predicado SQL de "negociação ativa" (não adiada ou com a data de
 * retomada já chegada). `today` é "AAAA-MM-DD" em São Paulo, injetado para os
 * testes e o job controlarem o relógio.
 */
export const dealActiveSql = (today: string) =>
  sql`(${deals.snoozedUntil} is null or ${deals.snoozedUntil} <= ${today}::date)`;

/**
 * Adia uma negociação aberta até `until` (substitui a data se já adiada).
 */
export async function snoozeDeal(
  db: Db,
  input: { actor: string; dealId: string; now?: Date; until: string },
) {
  const now = input.now ?? new Date();

  return db.transaction(async (tx) => {
    const deal = await lockDeal(tx, input.dealId);

    if (deal.status !== 'open')
      throw new DealError('NOT_OPEN', 'Só negociações abertas podem ser adiadas.');

    const invalid = validateSnoozeUntil(input.until, spYmd(now));

    if (invalid) throw new DealError('INVALID_DATE', invalid);

    const [updated] = await tx
      .update(deals)
      .set({ snoozedUntil: input.until, snoozedAt: now })
      .where(eq(deals.id, deal.id))
      .returning();

    await audit(tx, {
      entity: 'deal',
      entityId: deal.id,
      action: 'snooze',
      actor: input.actor,
      diff: { from: deal.snoozedUntil, to: input.until },
    });

    return updated!;
  });
}

/**
 * Reativa uma negociação adiada. Sem adiamento é um no-op (sem auditoria).
 */
export async function unsnoozeDeal(db: Db, input: { actor: string; dealId: string }) {
  return db.transaction(async (tx) => {
    const deal = await lockDeal(tx, input.dealId);

    if (deal.snoozedUntil === null) return deal;

    const [updated] = await tx
      .update(deals)
      .set({ snoozedUntil: null, snoozedAt: null })
      .where(eq(deals.id, deal.id))
      .returning();

    await audit(tx, {
      entity: 'deal',
      entityId: deal.id,
      action: 'unsnooze',
      actor: input.actor,
      diff: { until: deal.snoozedUntil, reason: 'manual' },
    });

    return updated!;
  });
}

/**
 * Job diário `resume-deals`: limpa o adiamento das negociações cuja data
 * chegou. Idempotente.
 */
export async function resumeDueDeals(db: Db, now: Date): Promise<number> {
  const today = spYmd(now);

  return db.transaction(async (tx) => {
    const due = and(eq(deals.status, 'open'), lte(deals.snoozedUntil, today));
    // RETURNING devolveria o valor novo (nulo); lê antes para auditar a data limpa
    const rows = await tx
      .select({ id: deals.id, until: deals.snoozedUntil })
      .from(deals)
      .where(due)
      .orderBy(deals.id)
      .for('update');

    if (!rows.length) return 0;

    await tx
      .update(deals)
      .set({ snoozedUntil: null, snoozedAt: null })
      .where(
        inArray(
          deals.id,
          rows.map((r) => r.id),
        ),
      );

    for (const r of rows)
      await audit(tx, {
        entity: 'deal',
        entityId: r.id,
        action: 'unsnooze',
        actor: 'job',
        diff: { until: r.until, reason: 'due' },
      });

    return rows.length;
  });
}
