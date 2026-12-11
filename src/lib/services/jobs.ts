import { and, eq, gte, inArray, lt, ne, notExists, sql } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { addBusinessDays, spDateTime, spYmd } from '@/lib/followups/business-days';
import { DIAGNOSE_STAGE_KEY } from '@/lib/funnel/status-sync';

import { type SyncContext, syncReminders } from './calendar-sync';
import { dealActiveSql } from './deal-active';
import { resumeDueDeals } from './deal-snooze';
import { type CompletionSkips, completionSkips } from './reminders';
import { applyRules, businessCalendar } from './rules';

const {
  jobRuns,
  reminders,
  deals,
  dealStages,
  dealStageHistory,
  interactions,
  prospectingQueue,
  leads,
} = schema;

const STALLED_DAYS = 10;
const REPLAY_HOURS = 48;
const LEASE_MINUTES = 30;

/**
 * Reapplies rules to recent events (only creates; `dedupe_key` avoids
 * duplicates; a lead interaction with an open reminder creates nothing, same
 * guard as when logging one). An interaction recorded while completing a
 * reminder gets the same skips as at completion time
 * (`completed_by_interaction_id`).
 */
async function reapplyRules(db: Db, now: Date): Promise<number> {
  const since = new Date(now.getTime() - REPLAY_HOURS * 3_600_000);
  let n = 0;
  const inters = await db.select().from(interactions).where(gte(interactions.createdAt, since));
  const skips = new Map<string, CompletionSkips>();

  if (inters.length) {
    const done = await db
      .select({
        dedupeKey: reminders.dedupeKey,
        messageChannel: reminders.messageChannel,
        interactionId: reminders.completedByInteractionId,
      })
      .from(reminders)
      .where(
        inArray(
          reminders.completedByInteractionId,
          inters.map((i) => i.id),
        ),
      );

    for (const d of done) if (d.interactionId) skips.set(d.interactionId, completionSkips(d));
  }

  for (const i of inters)
    n += (
      await db.transaction((tx) =>
        applyRules(
          tx,
          { type: 'interaction_logged', interactionId: i.id, leadId: i.leadId, dealId: i.dealId },
          { replay: true, now, ...skips.get(i.id) },
        ),
      )
    ).length;
  const hist = await db
    .select({ h: dealStageHistory, leadId: deals.leadId })
    .from(dealStageHistory)
    .innerJoin(deals, eq(deals.id, dealStageHistory.dealId))
    .where(and(gte(dealStageHistory.movedAt, since), eq(deals.status, 'open')));
  for (const { h, leadId } of hist)
    n += (
      await db.transaction((tx) =>
        applyRules(
          tx,
          {
            type: h.fromStageId === null ? 'deal_created' : 'deal_stage_entered',
            dealId: h.dealId,
            leadId,
            stageId: h.toStageId,
            fromStageId: h.fromStageId,
            historyId: h.id,
            source: h.source,
          },
          { replay: true, now },
        ),
      )
    ).length;

  return n;
}

/**
 * "Negociação parada": open for more than 10 business days in the same stage
 * and without an open reminder. Deals in "A diagnosticar" are excluded: the
 * backlog of undiagnosed leads is expected (#129).
 */
async function createStalled(db: Db, now: Date): Promise<number> {
  const cal = await businessCalendar(db);
  const today = spYmd(now);
  // calendar slack (10 business days < 10 calendar days); the exact cut is made in business days below
  const candidates = await db
    .select({ d: deals })
    .from(deals)
    .innerJoin(leads, eq(leads.id, deals.leadId))
    .innerJoin(dealStages, eq(dealStages.id, deals.stageId))
    .where(
      and(
        eq(deals.status, 'open'),
        ne(dealStages.key, DIAGNOSE_STAGE_KEY),
        dealActiveSql(today),
        eq(leads.doNotContact, false),
        lt(deals.stageEnteredAt, new Date(now.getTime() - STALLED_DAYS * 86_400_000)),
        notExists(
          db
            .select({ one: sql`1` })
            .from(reminders)
            .where(and(eq(reminders.dealId, deals.id), eq(reminders.status, 'open'))),
        ),
      ),
    );
  let n = 0;
  for (const { d } of candidates) {
    if (addBusinessDays(spYmd(d.stageEnteredAt), STALLED_DAYS, cal) >= today) continue;

    // Re-check the deal under its row lock: `snoozeDeal` locks the same row, so a deal
    // postponed after the candidate query is skipped instead of getting a reminder that
    // the postponement (which only moves existing reminders) would never shift. `resume-deals`
    // locks it too, so a "Retomar negociação" reminder it inserted meanwhile is seen below
    n += await db.transaction(async (tx) => {
      const [still] = await tx
        .select({ id: deals.id })
        .from(deals)
        .innerJoin(dealStages, eq(dealStages.id, deals.stageId))
        .where(
          and(
            eq(deals.id, d.id),
            eq(deals.status, 'open'),
            ne(dealStages.key, DIAGNOSE_STAGE_KEY),
            dealActiveSql(today),
          ),
        )
        .for('update', { of: deals });

      if (!still) return 0;

      const [hasOpen] = await tx
        .select({ id: reminders.id })
        .from(reminders)
        .where(and(eq(reminders.dealId, d.id), eq(reminders.status, 'open')))
        .limit(1);

      if (hasOpen) return 0;

      const created = await tx
        .insert(reminders)
        .values({
          leadId: d.leadId,
          dealId: d.id,
          title: 'Destravar negociação',
          dueAt: spDateTime(addBusinessDays(today, 1, cal), '09:30'),
          source: 'rule',
          // once per stay in the stage
          dedupeKey: `stalled:${d.id}:${d.stageEnteredAt.toISOString()}`,
        })
        .onConflictDoNothing({ target: reminders.dedupeKey })
        .returning({ id: reminders.id });

      return created.length;
    });
  }

  return n;
}

/**
 * Expired queue leases (30 min) become free again.
 */
async function releaseLeases(db: Db, now: Date): Promise<number> {
  const freed = await db
    .update(prospectingQueue)
    .set({ claimedAt: null })
    .where(
      and(
        eq(prospectingQueue.status, 'pending'),
        lt(prospectingQueue.claimedAt, new Date(now.getTime() - LEASE_MINUTES * 60_000)),
      ),
    )
    .returning({ p: prospectingQueue.position });

  return freed.length;
}

interface JobOpts {
  executionId?: null | string;
  now?: Date;
}

/**
 * Common job skeleton: records the run in `job_runs` (idempotent by
 * `executionId`), runs each step in isolation and stores the result.
 */
async function runJob(
  db: Db,
  job: string,
  opts: JobOpts,
  steps: (
    step: (name: string, fn: () => Promise<unknown>) => Promise<void>,
    now: Date,
  ) => Promise<void>,
) {
  const now = opts.now ?? new Date();
  const [run] = await db
    .insert(jobRuns)
    .values({ job, executionId: opts.executionId ?? null })
    .onConflictDoNothing({ target: jobRuns.executionId })
    .returning();

  if (!run) return { duplicate: true as const };

  const stats: Record<string, unknown> = {};
  const errors: string[] = [];

  await steps(async (name, fn) => {
    try {
      stats[name] = await fn();
    } catch (e) {
      errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, now);
  await db
    .update(jobRuns)
    .set({
      finishedAt: new Date(),
      status: errors.length ? 'error' : 'ok',
      stats,
      error: errors.join('; ') || null,
    })
    .where(eq(jobRuns.id, run.id));

  return { duplicate: false as const, status: errors.length ? 'error' : 'ok', stats, errors };
}

/**
 * Job `followups` (SPEC 11), hourly. Idempotent by `executionId` (`ce-id` from
 * the Schedules or `X-Run-Id`): a second call with the same id does nothing.
 * Each step fails in isolation.
 */
export function runFollowupsJob(db: Db, ctx: SyncContext, opts: JobOpts = {}) {
  return runJob(db, 'followups', opts, async (step, now) => {
    await step('reapplied', () => reapplyRules(db, now));
    await step('stalled', () => createStalled(db, now));
    await step('sync', () => syncReminders(db, ctx, { mode: 'job', now }));
    await step('leasesReleased', () => releaseLeases(db, now));
  });
}

/**
 * Job `resume-deals`, once a day (06:00 UTC, 03:00 in São Paulo): resumes the
 * postponed deals whose resume date has arrived. The date has day granularity
 * and the "active" view already holds from the start of the day
 * (`dealActiveSql`), so the job clears the postponement, audits it and creates
 * a "Retomar negociação" reminder for each resumed deal without an open one.
 * `stats.resumed` is `{ deals, reminders }`. Same idempotency as `followups`.
 */
export function runResumeDealsJob(db: Db, opts: JobOpts = {}) {
  return runJob(db, 'resume-deals', opts, async (step, now) => {
    await step('resumed', () => resumeDueDeals(db, now));
  });
}
