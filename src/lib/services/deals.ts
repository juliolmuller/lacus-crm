import { and, asc, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { spYmd } from '@/lib/followups/business-days';
import { isDealActive } from '@/lib/funnel/deal-snooze';
import { keyBetween, needsRebalance, rebalanceKeys } from '@/lib/funnel/fractional';
import {
  DIAGNOSE_STAGE_KEY,
  DNC_REASON,
  stageEntryStatus,
  type StatusChange,
  syncedStatus,
} from '@/lib/funnel/status-sync';
import { type ContactStatus } from '@/lib/leads/labels';
import { reminderMessageLink } from '@/lib/leads/links';

import { dealActiveSql } from './deal-active';
import { setDoNotContact } from './leads';
import { nextDueByLead, nextMessageByLead } from './reminders';
import { applyRules } from './rules';

const { deals, dealStages, dealStageHistory, leads, niches, regions, interactions, reminders } =
  schema;

type Source = (typeof schema.actorSource.enumValues)[number];
export type Deal = typeof deals.$inferSelect;
export type Stage = typeof dealStages.$inferSelect;

export class DealError extends Error {
  public constructor(
    public code:
      | 'DO_NOT_CONTACT'
      | 'INVALID_DATE'
      | 'NOT_FOUND'
      | 'NOT_OPEN'
      | 'OPEN_EXISTS'
      | 'STAGE_NOT_FOUND'
      | 'USE_CLOSE',
    message: string,
  ) {
    super(message);
  }
}

/**
 * PLAN D4: stage equivalent to the lead status. `discarded` does not become a
 * deal.
 */
export const stageKeyForStatus = (
  s: ContactStatus,
): 'contacted' | 'lost' | 'negotiating' | 'talking' | 'to_diagnose' | 'won' | null =>
  (
    ({
      new: 'to_diagnose',
      to_contact: 'to_diagnose',
      contacted: 'contacted',
      no_response: 'contacted',
      replied: 'talking',
      negotiating: 'negotiating',
      client: 'won',
      lost: 'lost',
      discarded: null,
    }) as const
  )[s];

const pgCode = (e: unknown): string | undefined =>
  ((e as { cause?: { code?: string } }).cause?.code ?? (e as { code?: string }).code) as
    string | undefined;
const pgMessage = (e: unknown): string =>
  String((e as { cause?: { message?: string } }).cause?.message ?? (e as Error).message);

/**
 * Translates the database errors that the interface needs to explain.
 */
function translate(e: unknown): never {
  if (pgMessage(e).includes('LEAD_DO_NOT_CONTACT'))
    throw new DealError('DO_NOT_CONTACT', 'Este lead está marcado como Não contatar.');

  if (pgCode(e) === '23505')
    throw new DealError('OPEN_EXISTS', 'Este lead já tem uma negociação aberta.');

  throw e;
}

async function stageBy(db: Db, where: ReturnType<typeof eq>) {
  const [s] = await db.select().from(dealStages).where(where);

  if (!s) throw new DealError('STAGE_NOT_FOUND', 'Etapa não encontrada.');

  return s;
}

const closedStage = async (db: Db, kind: 'lost' | 'won') => {
  const [s] = await db
    .select()
    .from(dealStages)
    .where(
      and(
        eq(kind === 'won' ? dealStages.isWon : dealStages.isLost, true),
        isNull(dealStages.archivedAt),
      ),
    )
    .orderBy(asc(dealStages.sort))
    .limit(1);

  if (!s) throw new DealError('STAGE_NOT_FOUND', 'Etapa não encontrada.');

  return s;
};

export async function lockDeal(tx: Db, id: string) {
  const [d] = await tx.select().from(deals).where(eq(deals.id, id)).for('update');

  if (!d) throw new DealError('NOT_FOUND', 'Negociação não encontrada.');

  return d;
}

/**
 * Entering a stage sets the lead status, forward only (PLAN D3); entering "A
 * diagnosticar" changes nothing unless reopening (#128). Returns the proposed
 * change; only writes it with `apply` (default).
 */
async function syncLeadStatus(
  tx: Db,
  leadId: string,
  stage: Stage,
  force = false,
  apply = true,
): Promise<null | StatusChange> {
  const [lead] = await tx
    .select({ status: leads.contactStatus })
    .from(leads)
    .where(eq(leads.id, leadId));
  const next = lead && syncedStatus(lead.status, stageEntryStatus(stage, force), force);

  if (!lead || !next) return null;

  if (apply)
    await tx
      .update(leads)
      .set({ contactStatus: next, contactStatusChangedAt: new Date() })
      .where(eq(leads.id, leadId));

  return { from: lead.status, to: next };
}

/**
 * Rewrites the column keys (open ones) keeping the order.
 */
async function rebalance(tx: Db, stageId: number): Promise<void> {
  const rows = await tx
    .select({ id: deals.id })
    .from(deals)
    .where(eq(deals.stageId, stageId))
    .orderBy(asc(deals.position));
  const keys = rebalanceKeys(rows.length);
  for (const [i, r] of rows.entries())
    await tx.update(deals).set({ position: keys[i]! }).where(eq(deals.id, r.id));
}

const positionOf = async (
  tx: Db,
  id: null | string | undefined,
  stageId: number,
): Promise<null | string> => {
  if (!id) return null;

  const [r] = await tx
    .select({ p: deals.position })
    .from(deals)
    .where(and(eq(deals.id, id), eq(deals.stageId, stageId)));

  return r?.p ?? null;
};

async function lastPosition(tx: Db, stageId: number, exceptId?: string): Promise<null | string> {
  const [last] = await tx
    .select({ position: deals.position })
    .from(deals)
    .where(and(eq(deals.stageId, stageId), exceptId ? ne(deals.id, exceptId) : undefined))
    .orderBy(desc(deals.position))
    .limit(1);

  return last?.position ?? null;
}

/**
 * Position between the neighbors `prevId` (above) and `nextId` (below); without
 * neighbors, goes to the end.
 */
async function positionBetween(
  tx: Db,
  stageId: number,
  dealId: string,
  prevId?: null | string,
  nextId?: null | string,
): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    let prev = await positionOf(tx, prevId, stageId);
    const next = await positionOf(tx, nextId, stageId);

    if (prev === null && next === null) prev = await lastPosition(tx, stageId, dealId);

    const key = keyBetween(prev, next);

    if (key) return key;

    await rebalance(tx, stageId); // neighbors out of order or equal
  }

  return keyBetween(await lastPosition(tx, stageId, dealId), null)!;
}

interface Neighbors {
  nextId?: null | string;
  prevId?: null | string;
}

/**
 * Whether the lead ever had a deal, in any status.
 */
export async function hasAnyDeal(tx: Db, leadId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: deals.id })
    .from(deals)
    .where(eq(deals.leadId, leadId))
    .limit(1);

  return Boolean(row);
}

/**
 * Creates the deal (default: A diagnosticar), at the end of the stage, with
 * history. The default stage does not change the lead status (#128); others
 * sync it.
 */
export async function createDeal(
  db: Db,
  input: {
    leadId: string;
    serviceType?: null | string;
    source: Source;
    stageKey?: string;
    title?: string;
    value?: null | string;
  },
) {
  return db.transaction(async (tx) => {
    const stage = await stageBy(tx, eq(dealStages.key, input.stageKey ?? DIAGNOSE_STAGE_KEY));
    const [lead] = await tx.select().from(leads).where(eq(leads.id, input.leadId));

    if (!lead) throw new DealError('NOT_FOUND', 'Lead não encontrado.');

    if (lead.doNotContact)
      throw new DealError('DO_NOT_CONTACT', 'Este lead está marcado como Não contatar.');

    const closed = stage.isWon || stage.isLost;

    if (!closed) {
      const [open] = await tx
        .select({ id: deals.id })
        .from(deals)
        .where(and(eq(deals.leadId, lead.id), eq(deals.status, 'open')))
        .limit(1);

      if (open) throw new DealError('OPEN_EXISTS', 'Este lead já tem uma negociação aberta.');
    }

    const now = new Date();
    let deal: Deal;

    try {
      // savepoint: a trigger/index error does not abort the caller's transaction
      [deal] = (await tx.transaction(async (sp) =>
        sp
          .insert(deals)
          .values({
            leadId: lead.id,
            stageId: stage.id,
            title: input.title?.trim() || lead.name,
            position: keyBetween(await lastPosition(sp, stage.id), null)!,
            value: input.value ?? null,
            serviceType: input.serviceType ?? null,
            probability: stage.defaultProbability,
            status: stage.isWon ? 'won' : stage.isLost ? 'lost' : 'open',
            wonAt: stage.isWon ? now : null,
            lostAt: stage.isLost ? now : null,
          })
          .returning(),
      )) as [Deal];
    } catch (e) {
      translate(e);
    }

    const [hist] = await tx
      .insert(dealStageHistory)
      .values({ dealId: deal.id, fromStageId: null, toStageId: stage.id, source: input.source })
      .returning({ id: dealStageHistory.id });

    // the import respects the status that came from the spreadsheet
    if (input.source !== 'import') await syncLeadStatus(tx, lead.id, stage);

    await applyRules(tx, {
      type: 'deal_created',
      dealId: deal.id,
      leadId: lead.id,
      stageId: stage.id,
      historyId: hist!.id,
      source: input.source,
    });

    return deal;
  });
}

/**
 * Moves/reorders an open deal (or reopens a closed one) to a stage aberta.
 */
export async function moveDeal(
  db: Db,
  input: { dealId: string; source?: Source; stageId: number; syncLeadStatus?: boolean } & Neighbors,
) {
  return db.transaction(async (tx) => {
    const to = await stageBy(tx, eq(dealStages.id, input.stageId));

    if (to.isWon || to.isLost)
      throw new DealError('USE_CLOSE', 'Use o diálogo de Ganho ou Perdido.');

    const deal = await lockDeal(tx, input.dealId);

    return moveTx(tx, deal, to, input, input.source ?? 'ui', {
      syncLeadStatus: input.syncLeadStatus,
    });
  });
}

/**
 * Applies the current stage's status to the lead (forward only) after the owner
 * confirmed in the `ask` mode dialog. Recomputes on the server: only valid if
 * the deal is still open in `stageId`; otherwise it does nothing (null).
 */
export async function applyStageLeadStatus(
  db: Db,
  input: { dealId: string; stageId: number },
): Promise<null | StatusChange> {
  return db.transaction(async (tx) => {
    const deal = await lockDeal(tx, input.dealId);

    if (deal.status !== 'open' || deal.stageId !== input.stageId) return null;

    const stage = await stageBy(tx, eq(dealStages.id, input.stageId));

    if (stage.isWon || stage.isLost) return null;

    return syncLeadStatus(tx, deal.leadId, stage);
  });
}

async function moveTx(
  tx: Db,
  deal: Deal,
  to: Stage,
  n: Neighbors,
  source: Source,
  opts: { syncLeadStatus?: boolean } = {},
) {
  const changedStage = deal.stageId !== to.id;
  const reopened = deal.status !== 'open';
  const position = await positionBetween(tx, to.id, deal.id, n.prevId, n.nextId);
  let updated: Deal;

  try {
    [updated] = (await tx.transaction(async (sp) =>
      sp
        .update(deals)
        .set({
          stageId: to.id,
          position,
          ...(changedStage
            ? { stageEnteredAt: new Date(), probability: to.defaultProbability }
            : {}),
          ...(reopened ? { status: 'open', wonAt: null, lostAt: null, lostReason: null } : {}),
        })
        .where(eq(deals.id, deal.id))
        .returning(),
    )) as [Deal];
  } catch (e) {
    translate(e);
  }

  if (needsRebalance(position)) await rebalance(tx, to.id);

  let reminderIds: string[] = [];
  const leadStatus: { applied: null | StatusChange; proposed: null | StatusChange } = {
    proposed: null,
    applied: null,
  };

  if (changedStage) {
    const [hist] = await tx
      .insert(dealStageHistory)
      .values({ dealId: deal.id, fromStageId: deal.stageId, toStageId: to.id, source })
      .returning({ id: dealStageHistory.id });

    const apply = reopened || opts.syncLeadStatus !== false;
    const proposed = await syncLeadStatus(tx, deal.leadId, to, reopened, apply);

    leadStatus.proposed = proposed;
    leadStatus.applied = apply ? proposed : null;

    reminderIds = await applyRules(tx, {
      type: 'deal_stage_entered',
      dealId: deal.id,
      leadId: deal.leadId,
      stageId: to.id,
      fromStageId: deal.stageId,
      historyId: hist!.id,
      source,
    });
  }

  return { deal: updated, fromStageId: deal.stageId, changedStage, reminderIds, leadStatus };
}

/**
 * The lead's open deal and the `stageKey` target stage (D3).
 */
export async function openDealAndTarget(
  tx: Db,
  leadId: string,
  stageKey: string,
): Promise<{ open: { deal: Deal; sort: number } | null; target: null | Stage }> {
  const [open] = await tx
    .select({ deal: deals, sort: dealStages.sort })
    .from(deals)
    .innerJoin(dealStages, eq(dealStages.id, deals.stageId))
    .where(and(eq(deals.leadId, leadId), eq(deals.status, 'open')));
  const [target] = await tx.select().from(dealStages).where(eq(dealStages.key, stageKey));

  return { open: open ?? null, target: target ?? null };
}

/**
 * D3 effect of an interaction: takes the open deal of `found` (from
 * `openDealAndTarget`) to the target stage, if it is still before it.
 * `syncLeadStatus: false` does not apply the stage status.
 */
export async function advanceOpenDeal(
  tx: Db,
  { open, target }: Awaited<ReturnType<typeof openDealAndTarget>>,
  opts: { syncLeadStatus?: boolean } = {},
) {
  if (!open || !target || open.sort >= target.sort) return null;

  return moveTx(tx, open.deal, target, {}, 'rule', opts);
}

async function closeTx(
  tx: Db,
  deal: Deal,
  kind: 'lost' | 'won',
  patch: Partial<typeof deals.$inferInsert>,
) {
  const stage = await closedStage(tx, kind);
  const changedStage = deal.stageId !== stage.id;
  const now = new Date();
  const [updated] = await tx
    .update(deals)
    .set({
      stageId: stage.id,
      status: kind,
      position: keyBetween(await lastPosition(tx, stage.id, deal.id), null)!,
      probability: stage.defaultProbability,
      stageEnteredAt: changedStage ? now : deal.stageEnteredAt,
      wonAt: kind === 'won' ? (patch.wonAt ?? now) : null,
      lostAt: kind === 'lost' ? now : null,
      ...(kind === 'won' ? { lostReason: null } : {}),
      snoozedUntil: null,
      snoozedAt: null,
      ...patch,
    })
    .where(eq(deals.id, deal.id))
    .returning();
  const [hist] = changedStage
    ? await tx
        .insert(dealStageHistory)
        .values({ dealId: deal.id, fromStageId: deal.stageId, toStageId: stage.id, source: 'ui' })
        .returning({ id: dealStageHistory.id })
    : [];

  await syncLeadStatus(tx, deal.leadId, stage, true);
  await applyRules(tx, {
    type: 'deal_stage_entered',
    dealId: deal.id,
    leadId: deal.leadId,
    stageId: stage.id,
    fromStageId: deal.stageId,
    historyId: hist?.id,
    source: 'ui',
  });

  return updated!;
}

/**
 * Won: final value and date; the lead becomes Client.
 */
export async function winDeal(
  db: Db,
  input: { dealId: string; value?: null | string; wonAt?: Date },
) {
  return db.transaction(async (tx) => {
    const deal = await lockDeal(tx, input.dealId);

    return closeTx(tx, deal, 'won', {
      ...(input.value !== undefined ? { value: input.value } : {}),
      ...(input.wonAt ? { wonAt: input.wonAt } : {}),
    });
  });
}

/**
 * Lost: reason (+ free text); the lead becomes Lost. "Não contatar" applies the
 * SPEC 4.4 flow.
 */
export async function loseDeal(
  db: Db,
  input: { dealId: string; note?: null | string; reason: string },
) {
  return db.transaction(async (tx) => {
    const deal = await lockDeal(tx, input.dealId);
    const note = input.note?.trim();
    const updated = await closeTx(tx, deal, 'lost', {
      lostReason: note ? `${input.reason}: ${note}` : input.reason,
    });

    if (input.reason === DNC_REASON)
      await setDoNotContact(tx, deal.leadId, {
        reason: note || 'Perda por "Não contatar"',
        optOut: true,
      });

    return updated;
  });
}

export async function updateDeal(
  db: Db,
  id: string,
  patch: Partial<
    Pick<
      typeof deals.$inferInsert,
      'expectedCloseOn' | 'notes' | 'probability' | 'serviceType' | 'title' | 'value'
    >
  >,
) {
  const [d] = await db.update(deals).set(patch).where(eq(deals.id, id)).returning();

  if (!d) throw new DealError('NOT_FOUND', 'Negociação não encontrada.');

  return d;
}

const CLOSED_LIMIT = 30;

export interface BoardCard {
  daysInStage: number;
  followupOverdue: boolean;
  id: string;
  leadId: string;
  leadName: string;
  /**
   * Next open reminder of the lead (ISO)
   */
  nextFollowupAt: null | string;
  /**
   * Link of the ready-to-send message of the lead's next open reminder that has
   * one (only when it resolves: the lead has the phone or e-mail).
   */
  nextMessage: { channel: 'email' | 'whatsapp'; url: string } | null;
  niche: string;
  place: string;
  score: number;
  /**
   * Raw Claude session link; sanitize with `safeUrl` when rendering.
   */
  sessionUrl: null | string;
  /**
   * Postponed now (`!isDealActive`); drives the card marker.
   */
  snoozed: boolean;
  /**
   * Resume date (YYYY-MM-DD) when postponed, raw.
   */
  snoozedUntil: null | string;
  stageId: number;
  status: 'lost' | 'open' | 'won';
  title: string;
  value: null | string;
  whatsapp: null | string;
}
export type BoardStage = { count: number; total: string } & Stage;

/**
 * Columns = non-archived stages. Open: all, by position; closed: the 30 most
 * recent. Postponed deals are left out of the cards, counts and sums unless
 * `includeSnoozed` is set. `snoozedCount` is the number of open postponed deals
 * in those stages whatever the option. `today` (YYYY-MM-DD, São Paulo) is
 * injectable for tests.
 */
export async function listBoard(
  db: Db,
  opts: { includeSnoozed?: boolean; today?: string } = {},
): Promise<{ cards: BoardCard[]; snoozedCount: number; stages: BoardStage[] }> {
  const today = opts.today ?? spYmd(new Date());
  const active = opts.includeSnoozed ? undefined : dealActiveSql(today);
  const stages = await db
    .select()
    .from(dealStages)
    .where(isNull(dealStages.archivedAt))
    .orderBy(asc(dealStages.sort));
  const ids = stages.map((s) => s.id);
  const select = {
    id: deals.id,
    leadId: deals.leadId,
    stageId: deals.stageId,
    title: deals.title,
    value: deals.value,
    status: deals.status,
    snoozedUntil: deals.snoozedUntil,
    enteredAt: deals.stageEnteredAt,
    leadName: leads.name,
    score: leads.score,
    sessionUrl: leads.sessionUrl,
    phone: leads.phoneE164,
    email: leads.email,
    hasWhatsapp: leads.hasWhatsapp,
    niche: niches.name,
    neighborhood: regions.neighborhood,
    city: regions.city,
  };
  const base = () =>
    db
      .select(select)
      .from(deals)
      .innerJoin(leads, eq(leads.id, deals.leadId))
      .innerJoin(niches, eq(niches.id, leads.nicheId))
      .innerJoin(regions, eq(regions.id, leads.regionId));
  const [open, totals, [snoozedRow], ...closed] = await Promise.all([
    base()
      .where(and(inArray(deals.stageId, ids), eq(deals.status, 'open'), active))
      .orderBy(asc(deals.position)),
    db
      .select({
        stageId: deals.stageId,
        count: sql<number>`count(*)::int`,
        total: sql<string>`coalesce(sum(${deals.value}), 0)::text`,
      })
      .from(deals)
      .where(and(inArray(deals.stageId, ids), active))
      .groupBy(deals.stageId),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(deals)
      .where(
        and(
          inArray(deals.stageId, ids),
          eq(deals.status, 'open'),
          sql`not ${dealActiveSql(today)}`,
        ),
      ),
    ...stages
      .filter((s) => s.isWon || s.isLost)
      .map((s) =>
        base()
          .where(and(eq(deals.stageId, s.id), ne(deals.status, 'open')))
          .orderBy(desc(deals.stageEnteredAt))
          .limit(CLOSED_LIMIT),
      ),
  ]);
  const now = Date.now();
  const leadIds = [...new Set([...open, ...closed.flat()].map((r) => r.leadId))];
  const [next, messages] = await Promise.all([
    nextDueByLead(db, leadIds),
    nextMessageByLead(db, leadIds),
  ]);
  const nextMessage = (r: (typeof open)[number]): BoardCard['nextMessage'] => {
    const link = reminderMessageLink(messages.get(r.leadId) ?? null, {
      phoneE164: r.phone,
      email: r.email,
    });

    return link?.url && link.kind !== 'copy' ? { channel: link.kind, url: link.url } : null;
  };
  const toCard = (r: (typeof open)[number]): BoardCard => ({
    id: r.id,
    leadId: r.leadId,
    stageId: r.stageId,
    title: r.title,
    leadName: r.leadName,
    niche: r.niche,
    place: r.neighborhood ?? r.city,
    value: r.value,
    score: r.score,
    sessionUrl: r.sessionUrl,
    whatsapp: r.hasWhatsapp ? r.phone : null,
    daysInStage: Math.max(0, Math.floor((now - r.enteredAt.getTime()) / 86_400_000)),
    nextFollowupAt: next.get(r.leadId)?.toISOString() ?? null,
    nextMessage: nextMessage(r),
    followupOverdue: (next.get(r.leadId)?.getTime() ?? Infinity) < now,
    status: r.status,
    snoozed: !isDealActive(r.snoozedUntil, today),
    snoozedUntil: r.snoozedUntil,
  });
  const byStage = new Map(totals.map((t) => [t.stageId, t]));

  return {
    stages: stages.map((s): BoardStage => ({
      ...s,
      count: byStage.get(s.id)?.count ?? 0,
      total: byStage.get(s.id)?.total ?? '0',
    })),
    cards: [...open, ...closed.flat()].map(toCard),
    snoozedCount: snoozedRow?.count ?? 0,
  };
}

export type TimelineItem =
  | { at: Date; from: null | string; id: string; kind: 'stage'; source: Source; to: string }
  | { at: Date; id: string; kind: 'interaction'; row: typeof interactions.$inferSelect }
  | { at: Date; id: string; kind: 'reminder'; row: typeof reminders.$inferSelect };

interface DealRow {
  deal: Deal;
  lead: typeof leads.$inferSelect;
  niche: string;
  stage: Stage;
}

/**
 * The deal with its stage, lead and niche name, or null. Services-internal:
 * shared with `getDealWithLead`.
 */
export async function findDealRow(db: Db, id: string): Promise<DealRow | null> {
  const [row] = await db
    .select({ deal: deals, stage: dealStages, lead: leads, niche: niches.name })
    .from(deals)
    .innerJoin(dealStages, eq(dealStages.id, deals.stageId))
    .innerJoin(leads, eq(leads.id, deals.leadId))
    .innerJoin(niches, eq(niches.id, leads.nicheId))
    .where(eq(deals.id, id));

  return row ?? null;
}

/**
 * Deal-specific queries behind the deal page (no interactions: the caller owns
 * that query). Services-internal: shared with `getDealWithLead`.
 */
export async function loadDealExtras(db: Db, dealId: string, leadId: string) {
  const [hist, rems, stages, openRems] = await Promise.all([
    db
      .select()
      .from(dealStageHistory)
      .where(eq(dealStageHistory.dealId, dealId))
      .orderBy(desc(dealStageHistory.movedAt)),
    db.select().from(reminders).where(eq(reminders.dealId, dealId)).orderBy(desc(reminders.dueAt)),
    db.select().from(dealStages).orderBy(asc(dealStages.sort)),
    db
      .select()
      .from(reminders)
      .where(and(eq(reminders.leadId, leadId), eq(reminders.status, 'open')))
      .orderBy(asc(reminders.dueAt)),
  ]);

  return { hist, rems, stages, openRems };
}

/**
 * Builds the deal page payload (including the unified timeline) from
 * already-loaded parts. Services-internal: shared with `getDealWithLead`.
 */
export function buildDealDetail(
  row: DealRow,
  ints: Array<typeof interactions.$inferSelect>,
  extras: Awaited<ReturnType<typeof loadDealExtras>>,
) {
  const { hist, rems, stages, openRems } = extras;
  const name = new Map(stages.map((s) => [s.id, s.name]));
  const timeline: TimelineItem[] = [
    ...ints.map((r): TimelineItem => ({ kind: 'interaction', at: r.occurredAt, id: r.id, row: r })),
    ...hist.map((h): TimelineItem => ({
      kind: 'stage',
      at: h.movedAt,
      id: `h${h.id}`,
      from: h.fromStageId ? (name.get(h.fromStageId) ?? null) : null,
      to: name.get(h.toStageId) ?? '?',
      source: h.source,
    })),
    ...rems.map((r): TimelineItem => ({ kind: 'reminder', at: r.dueAt, id: r.id, row: r })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  return { ...row, timeline, openReminders: openRems };
}

/**
 * Deal page: the deal, the lead and the unified timeline (lead interactions +
 * stages + reminders).
 */
export async function getDealDetail(db: Db, id: string) {
  const row = await findDealRow(db, id);

  if (!row) return null;

  const [ints, extras] = await Promise.all([
    db
      .select()
      .from(interactions)
      .where(eq(interactions.leadId, row.deal.leadId))
      .orderBy(desc(interactions.occurredAt))
      .limit(100),
    loadDealExtras(db, id, row.deal.leadId),
  ]);

  return buildDealDetail(row, ints, extras);
}
export type DealDetail = NonNullable<Awaited<ReturnType<typeof getDealDetail>>>;
