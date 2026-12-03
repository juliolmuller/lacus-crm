import { and, eq, inArray, lte } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { spDateTime, spYmd } from '@/lib/followups/business-days';
import { shiftDueAt, snoozeShiftBase } from '@/lib/followups/deal-snooze-shift';
import { validateSnoozeUntil } from '@/lib/funnel/deal-snooze';

import { audit } from './audit';
import { DealError, lockDeal } from './deals';
import { businessCalendar } from './rules';

const { deals, reminders } = schema;

/**
 * Re-exported so existing callers keep importing the predicate from here.
 */
export { dealActiveSql } from './deal-active';

/**
 * Postpones an open deal until `until` (replaces the date if already postponed)
 * and moves the deal's open reminders in the same transaction: each keeps its
 * business-day offset from the base date (today, or the previous resume date
 * while still postponed) and its São Paulo time of day, counted from `until`.
 * Overdue and same-day reminders land on `until`. Reminders whose date changes
 * are marked for Google Calendar re-sync. Returns the deal and how many
 * reminders moved.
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

    const today = spYmd(now);
    const invalid = validateSnoozeUntil(input.until, today);

    if (invalid) throw new DealError('INVALID_DATE', invalid);

    // deal.snoozedUntil still holds the previous resume date here; the offsets of the
    // existing reminders were placed relative to it
    const base = snoozeShiftBase(deal.snoozedUntil, today);
    const cal = await businessCalendar(tx);
    const open = await tx
      .select({ id: reminders.id, dueAt: reminders.dueAt })
      .from(reminders)
      .where(and(eq(reminders.dealId, deal.id), eq(reminders.status, 'open')))
      .orderBy(reminders.id)
      .for('update');

    let remindersMoved = 0;

    for (const r of open) {
      const dueAt = shiftDueAt(r.dueAt, base, input.until, cal);

      // an unchanged date needs no Google Calendar update and is not reported as moved
      if (dueAt.getTime() === r.dueAt.getTime()) continue;

      await tx
        .update(reminders)
        .set({ dueAt, syncStatus: 'pending', syncAttempts: 0, syncError: null })
        .where(eq(reminders.id, r.id));
      remindersMoved++;
    }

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
      diff: { from: deal.snoozedUntil, to: input.until, remindersMoved },
    });

    return { deal: updated!, remindersMoved };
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
 * Time of day (São Paulo) of the "Retomar negociação" reminder.
 */
const RESUME_REMINDER_TIME = '09:00';

/**
 * Daily `resume-deals` job: clears the postponement of every open deal whose
 * date has arrived and, for each resumed deal whose lead can be contacted and
 * that has no open reminder, creates one "Retomar negociação" reminder due at
 * 09:00 of the run day (a recovery run after 09:00 makes it overdue at once).
 * The `dedupeKey` `resume:{dealId}:{cleared date}` makes it idempotent.
 * Existing reminders are never moved or changed. Returns how many deals were
 * resumed and how many reminders were created.
 */
export async function resumeDueDeals(
  db: Db,
  now: Date,
): Promise<{ deals: number; reminders: number }> {
  const today = spYmd(now);

  return db.transaction(async (tx) => {
    const due = and(eq(deals.status, 'open'), lte(deals.snoozedUntil, today));
    // RETURNING would give the new (null) value: read first to audit the cleared date
    const rows = await tx
      .select({
        id: deals.id,
        until: deals.snoozedUntil,
        leadId: deals.leadId,
        doNotContact: schema.leads.doNotContact,
      })
      .from(deals)
      .innerJoin(schema.leads, eq(schema.leads.id, deals.leadId))
      .where(due)
      .orderBy(deals.id)
      .for('update', { of: deals });

    if (!rows.length) return { deals: 0, reminders: 0 };

    await tx
      .update(deals)
      .set({ snoozedUntil: null, snoozedAt: null })
      .where(
        inArray(
          deals.id,
          rows.map((r) => r.id),
        ),
      );

    let created = 0;

    for (const r of rows) {
      let reminderCreated = false;

      // the DB trigger refuses reminders for do-not-contact leads
      if (!r.doNotContact) {
        const [open] = await tx
          .select({ id: reminders.id })
          .from(reminders)
          .where(and(eq(reminders.dealId, r.id), eq(reminders.status, 'open')))
          .limit(1);

        if (!open) {
          const inserted = await tx
            .insert(reminders)
            .values({
              leadId: r.leadId,
              dealId: r.id,
              title: 'Retomar negociação',
              dueAt: spDateTime(today, RESUME_REMINDER_TIME),
              source: 'rule',
              dedupeKey: `resume:${r.id}:${r.until}`,
            })
            .onConflictDoNothing({ target: reminders.dedupeKey })
            .returning({ id: reminders.id });

          reminderCreated = inserted.length > 0;
        }
      }

      if (reminderCreated) created++;

      await audit(tx, {
        entity: 'deal',
        entityId: r.id,
        action: 'unsnooze',
        actor: 'job',
        diff: { until: r.until, reason: 'due', reminderCreated },
      });
    }

    return { deals: rows.length, reminders: created };
  });
}
