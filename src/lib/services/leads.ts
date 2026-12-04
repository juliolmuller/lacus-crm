import { and, asc, eq, gt, inArray, or, sql } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { suppressionKeys } from '@/lib/hash';
import { spDate } from '@/lib/leads/csv';
import { normalizeName, normalizePhone, type ParsedPlace } from '@/lib/normalize';
import { computeScore, type ScoreNiche, type ScoreSettings } from '@/lib/score';
import { parseSetting, settingDefaults } from '@/lib/validation/settings';

const { leads, niches, regions, settings, suppressionList, deals, dealStages, dealStageHistory } =
  schema;
const { reminders, interactions } = schema;

export type Lead = typeof leads.$inferSelect;
/**
 * Editable fields (database columns, values already converted). The derived
 * ones are computed here.
 */
export type LeadValues = Partial<
  Omit<
    typeof leads.$inferInsert,
    | 'createdAt'
    | 'doNotContact'
    | 'doNotContactAt'
    | 'doNotContactReason'
    | 'nameNormalized'
    | 'phoneE164'
    | 'score'
    | 'scoreBreakdown'
    | 'scoreComputedAt'
    | 'updatedAt'
  >
>;

export class LeadError extends Error {
  public constructor(
    public code: 'ALREADY_DNC' | 'NAME_MISMATCH' | 'NOT_FOUND' | 'SUPPRESSED',
    message: string,
  ) {
    super(message);
  }
}

const sameValue = (key: string, a: unknown, b: unknown): boolean => {
  if (key === 'lastContactAt') {
    // the spreadsheet and the form only have the date: compares the day in São Paulo
    return (a instanceof Date ? spDate(a) : null) === (b instanceof Date ? spDate(b) : null);
  }

  if (a instanceof Date || b instanceof Date) return +new Date(a as Date) === +new Date(b as Date);

  return (a ?? null) === (b ?? null);
};

/**
 * Patch keys whose value differs from the current lead (avoids rewriting what
 * did not mudou).
 */
export const changedFields = (current: object, patch: object): string[] =>
  Object.entries(patch)
    .filter(([k, v]) => !sameValue(k, (current as Record<string, unknown>)[k], v))
    .map(([k]) => k);

export async function getScoreSettings(db: Db): Promise<ScoreSettings> {
  const rows = await db
    .select()
    .from(settings)
    .where(inArray(settings.key, ['score_weights', 'score_thresholds']));
  const get = <K extends 'score_thresholds' | 'score_weights'>(key: K) =>
    parseSetting(key, rows.find((r) => r.key === key)?.value ?? settingDefaults[key]);

  return { weights: get('score_weights'), thresholds: get('score_thresholds') };
}

/**
 * Fields computed from the full lead: E.164 phone, normalized name e score.
 */
export function deriveFields(
  lead: ({ name: string } & LeadValues) | Lead,
  niche: ScoreNiche,
  s: ScoreSettings,
) {
  const { score, breakdown } = computeScore(
    {
      websiteStatus: lead.websiteStatus ?? 'unknown',
      mapsRating: lead.mapsRating ?? null,
      mapsReviews: lead.mapsReviews ?? null,
      hasActiveAds: lead.hasActiveAds ?? false,
      instagramActive: lead.instagramActive ?? false,
      hasWhatsapp: lead.hasWhatsapp ?? false,
      decisionMakerContact: lead.decisionMakerContact ?? null,
      strongLocalCompetition: lead.strongLocalCompetition ?? false,
    },
    niche,
    s,
  );

  return {
    phoneE164: normalizePhone(lead.phone),
    nameNormalized: normalizeName(lead.name),
    score,
    scoreBreakdown: breakdown,
    scoreComputedAt: new Date(),
  };
}

export async function resolveNiche(db: Db, name: string) {
  const all = await db.select().from(niches);
  const n = normalizeName(name);

  return all.find((x) => normalizeName(x.name) === n) ?? null;
}

/**
 * Region by label; creates it if it does not exist (SPEC 6.2).
 */
export async function resolveRegion(db: Db, p: ParsedPlace, sourceSheetId?: null | string) {
  await db
    .insert(regions)
    .values({
      state: p.state,
      city: p.city,
      neighborhood: p.neighborhood,
      label: p.label,
      sourceSheetId: sourceSheetId ?? null,
    })
    .onConflictDoNothing({ target: regions.label });

  const [r] = await db.select().from(regions).where(eq(regions.label, p.label));

  return r!;
}

interface Keys {
  nameNormalized: string;
  phoneE164?: null | string;
  placeId?: null | string;
  regionId: number;
}

/**
 * Duplicates by place_id, phone or normalized name + region.
 */
export async function findDuplicates(
  db: Db,
  k: Keys,
  excludeId?: string,
): Promise<Array<{ id: string; name: string; reasons: string[]; regionLabel: string }>> {
  const conds = [
    k.placeId ? eq(leads.placeId, k.placeId) : undefined,
    k.phoneE164 ? eq(leads.phoneE164, k.phoneE164) : undefined,
    and(eq(leads.nameNormalized, k.nameNormalized), eq(leads.regionId, k.regionId)),
  ].filter((c) => c !== undefined);
  const rows = await db
    .select({
      id: leads.id,
      name: leads.name,
      placeId: leads.placeId,
      phoneE164: leads.phoneE164,
      nameNormalized: leads.nameNormalized,
      regionId: leads.regionId,
      regionLabel: regions.label,
    })
    .from(leads)
    .innerJoin(regions, eq(regions.id, leads.regionId))
    .where(and(or(...conds), excludeId ? sql`${leads.id} <> ${excludeId}` : undefined));

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    regionLabel: r.regionLabel,
    reasons: [
      k.placeId && r.placeId === k.placeId && 'place_id',
      k.phoneE164 && r.phoneE164 === k.phoneE164 && 'telefone',
      r.nameNormalized === k.nameNormalized && r.regionId === k.regionId && 'nome + região',
    ].filter((x): x is string => !!x),
  }));
}

export async function isSuppressed(
  db: Db,
  l: {
    nameNormalized: string;
    phoneE164?: null | string;
    placeId?: null | string;
    regionLabel: string;
  },
): Promise<boolean> {
  const h = suppressionKeys(l);
  const conds = [
    l.placeId ? eq(suppressionList.placeId, l.placeId) : undefined,
    h.phoneE164Hash ? eq(suppressionList.phoneE164Hash, h.phoneE164Hash) : undefined,
    eq(suppressionList.nameRegionHash, h.nameRegionHash),
  ].filter((c) => c !== undefined);
  const [hit] = await db
    .select({ id: suppressionList.id })
    .from(suppressionList)
    .where(or(...conds))
    .limit(1);

  return !!hit;
}

export type CreateResult =
  | { duplicates: Awaited<ReturnType<typeof findDuplicates>>; ok: false; reason: 'duplicate' }
  | { lead: Lead; ok: true }
  | { ok: false; reason: 'suppressed' };

/**
 * Creates the lead (score and normalizations computed). Without `force`,
 * refuses a duplicate and a suppressed lead.
 */
export async function createLead(
  db: Db,
  input: { nicheId: number; regionId: number; values: { name: string } & LeadValues },
  opts: { force?: boolean } = {},
): Promise<CreateResult> {
  const [niche] = await db.select().from(niches).where(eq(niches.id, input.nicheId));
  const [region] = await db.select().from(regions).where(eq(regions.id, input.regionId));

  if (!niche || !region) throw new LeadError('NOT_FOUND', 'Nicho ou região inexistente');

  const settingsNow = await getScoreSettings(db);
  const derived = deriveFields(input.values, niche, settingsNow);
  const keys = { ...derived, placeId: input.values.placeId, regionId: region.id };

  if (await isSuppressed(db, { ...keys, regionLabel: region.label }))
    return { ok: false, reason: 'suppressed' };

  if (!opts.force) {
    const duplicates = await findDuplicates(db, keys);

    if (duplicates.length) return { ok: false, reason: 'duplicate', duplicates };
  }

  const [lead] = await db
    .insert(leads)
    .values({ ...input.values, ...derived, nicheId: niche.id, regionId: region.id })
    .returning();

  return { ok: true, lead: lead! };
}

export async function getLead(db: Db, id: string) {
  const [row] = await db
    .select({ lead: leads, niche: niches, region: regions })
    .from(leads)
    .innerJoin(niches, eq(niches.id, leads.nicheId))
    .innerJoin(regions, eq(regions.id, leads.regionId))
    .where(eq(leads.id, id));

  return row ?? null;
}

/**
 * Updates fields and recomputes derived values (score only changes if something
 * that counts changed, but recomputing is cheap).
 */
export async function updateLead(
  db: Db,
  id: string,
  patch: { nicheId?: number; regionId?: number } & LeadValues,
) {
  const cur = await getLead(db, id);

  if (!cur) throw new LeadError('NOT_FOUND', 'Lead não encontrado');

  const merged = { ...cur.lead, ...patch };
  const niche =
    patch.nicheId && patch.nicheId !== cur.niche.id
      ? (await db.select().from(niches).where(eq(niches.id, patch.nicheId)))[0]!
      : cur.niche;
  const derived = deriveFields(merged, niche, await getScoreSettings(db));
  const statusChanged = patch.contactStatus && patch.contactStatus !== cur.lead.contactStatus;
  const [lead] = await db
    .update(leads)
    .set({
      ...patch,
      ...derived,
      ...(statusChanged ? { contactStatusChangedAt: new Date() } : {}),
    })
    .where(eq(leads.id, id))
    .returning();

  return lead!;
}

/**
 * SPEC 4.4: all in one transaction. `optOut` also writes to the
 * suppression_list.
 */
export async function setDoNotContact(
  db: Db,
  id: string,
  input: { optOut: boolean; reason: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    const cur = await getLead(tx, id);

    if (!cur) throw new LeadError('NOT_FOUND', 'Lead não encontrado');

    if (cur.lead.doNotContact) throw new LeadError('ALREADY_DNC', 'Lead já está como Não contatar');

    const now = new Date();

    // lock the open deals first, in id order: `snoozeDeal` locks the deal and then its
    // reminders, so taking the reminder locks before the deal lock could deadlock with it
    const open = await tx
      .select()
      .from(deals)
      .where(and(eq(deals.leadId, id), eq(deals.status, 'open')))
      .orderBy(deals.id)
      .for('update');

    // 1. open reminders canceled; those with a Calendar event stay pending removal
    await tx
      .update(reminders)
      .set({
        status: 'canceled',
        syncStatus: sql`case when ${reminders.googleEventId} is not null then 'pending'::sync_status else 'disabled'::sync_status end`,
      })
      .where(and(eq(reminders.leadId, id), eq(reminders.status, 'open')));

    // 2. open deals go to Perdido
    const [lost] = await tx.select().from(dealStages).where(eq(dealStages.key, 'lost'));
    for (const d of open) {
      await tx
        .update(deals)
        .set({
          stageId: lost!.id,
          status: 'lost',
          lostReason: 'Não contatar',
          lostAt: now,
          stageEnteredAt: now,
          snoozedUntil: null,
          snoozedAt: null,
        })
        .where(eq(deals.id, d.id));
      await tx
        .insert(dealStageHistory)
        .values({ dealId: d.id, fromStageId: d.stageId, toStageId: lost!.id, source: 'ui' });
    }
    // 3 e 4. status e motivo
    await tx
      .update(leads)
      .set({
        contactStatus: 'discarded',
        contactStatusChangedAt: now,
        doNotContact: true,
        doNotContactReason: input.reason,
        doNotContactAt: now,
      })
      .where(eq(leads.id, id));
    await tx.insert(interactions).values({
      leadId: id,
      type: 'system',
      direction: 'internal',
      summary: 'Marcado como "Não contatar"',
      body: input.reason,
      createdBy: 'user',
    });

    // 5. suppression_list only for opt-out
    if (input.optOut) {
      await tx.insert(suppressionList).values({
        placeId: cur.lead.placeId,
        ...suppressionKeys({
          phoneE164: cur.lead.phoneE164,
          nameNormalized: cur.lead.nameNormalized ?? normalizeName(cur.lead.name),
          regionLabel: cur.region.label,
        }),
        reason: `opt_out: ${input.reason}`,
      });
    }
  });
}

/**
 * Hard delete (SPEC 4.4). The user types the name; the database cascade takes
 * deals, interactions and reminders.
 */
export async function deleteLead(db: Db, id: string, typedName: string): Promise<void> {
  await db.transaction(async (tx) => {
    const cur = await getLead(tx, id);

    if (!cur) throw new LeadError('NOT_FOUND', 'Lead não encontrado');

    if (typedName.trim() !== cur.lead.name.trim())
      throw new LeadError('NAME_MISMATCH', 'O nome digitado não confere');

    await tx.insert(suppressionList).values({
      placeId: cur.lead.placeId,
      ...suppressionKeys({
        phoneE164: cur.lead.phoneE164,
        nameNormalized: cur.lead.nameNormalized ?? normalizeName(cur.lead.name),
        regionLabel: cur.region.label,
      }),
      reason: 'deleted',
    });
    await tx.delete(leads).where(eq(leads.id, id));
  });
}

/**
 * Recomputes the score of all leads, 500 per transaction (used when the weights
 * mudam).
 */
export async function recomputeAllScores(db: Db, batchSize = 500): Promise<number> {
  const s = await getScoreSettings(db);
  let after: null | string = null;
  let changed = 0;
  for (;;) {
    const batch: Array<{ lead: Lead; niche: null | typeof niches.$inferSelect }> = await db
      .select({ lead: leads, niche: niches })
      .from(leads)
      .leftJoin(niches, eq(niches.id, leads.nicheId))
      .where(after ? gt(leads.id, after) : undefined)
      .orderBy(asc(leads.id))
      .limit(batchSize);

    if (!batch.length) return changed;

    await db.transaction(async (tx) => {
      for (const { lead, niche } of batch) {
        const { score, breakdown } = computeScore(lead, niche, s);
        const stored = (lead.scoreBreakdown ?? {}) as Record<string, number>; // jsonb reorders the keys

        if (score === lead.score && Object.entries(breakdown).every(([k, v]) => stored[k] === v))
          continue;

        await tx
          .update(leads)
          .set({ score, scoreBreakdown: breakdown, scoreComputedAt: new Date() })
          .where(eq(leads.id, lead.id));
        changed++;
      }
    });
    after = batch[batch.length - 1]!.lead.id;
  }
}
