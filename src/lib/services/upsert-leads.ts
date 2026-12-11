import { and, eq, isNull } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { DIAGNOSE_STAGE_KEY } from '@/lib/funnel/status-sync';
import { type ContactStatus } from '@/lib/leads/labels';
import { normalizeName, normalizePhone, parseCityNeighborhood } from '@/lib/normalize';
import { type LeadInput, type UpsertInput } from '@/lib/validation/upsert';

import { audit } from './audit';
import { createDeal, DealError, hasAnyDeal, stageKeyForStatus } from './deals';
import {
  changedFields,
  deriveFields,
  getScoreSettings,
  isSuppressed,
  type LeadValues,
  resolveNiche,
  resolveRegion,
} from './leads';

const { dealStages, leads } = schema;

export class UpsertError extends Error {
  public constructor(
    public code: 'STAGE_NOT_FOUND' | 'UNKNOWN_NICHE',
    message: string,
  ) {
    super(message);
  }
}

export type SkipReason =
  'do_not_contact' | 'duplicate_name' | 'duplicate_phone' | 'invalid_region' | 'suppressed';

export interface UpsertResult {
  created: Array<{ id: string; ref: string }>;
  dealsCreated: Array<{ dealId: string; leadId: string; ref: string }>;
  skipped: Array<{ reason: SkipReason; ref: string }>;
  updated: Array<{ changed: string[]; id: string; ref: string }>;
}

const rating = (n: number | undefined): string | undefined =>
  n === undefined ? undefined : n.toFixed(1);

/**
 * SPEC 9.2: normalizes → suppression → matches (place_id, phone, name + region)
 * → updates only machine fields or inserts → opens the "A diagnosticar" deal
 * (new leads, and existing Novo/A abordar leads that never had a deal). All in
 * one transaction, with `audit_log`. Repeating the call does not change the
 * state. A missing or archived "A diagnosticar" stage rolls the batch back.
 */
export async function upsertLeads(
  db: Db,
  input: UpsertInput,
  actor: string,
): Promise<UpsertResult> {
  const out: UpsertResult = { created: [], updated: [], skipped: [], dealsCreated: [] };

  return db.transaction(async (tx) => {
    const scoreSettings = await getScoreSettings(tx);
    // a nonexistent niche is an error for the whole batch: nothing is written
    const nicheOf = new Map<string, typeof schema.niches.$inferSelect>();
    for (const l of input.leads) {
      const n = await resolveNiche(tx, l.nicheName);

      if (!n) throw new UpsertError('UNKNOWN_NICHE', `Unknown niche: "${l.nicheName}"`);

      nicheOf.set(l.nicheName, n);
    }
    const [diagnose] = await tx
      .select({ id: dealStages.id })
      .from(dealStages)
      .where(and(eq(dealStages.key, DIAGNOSE_STAGE_KEY), isNull(dealStages.archivedAt)));

    if (!diagnose)
      throw new UpsertError(
        'STAGE_NOT_FOUND',
        'Stage "A diagnosticar" (to_diagnose) is missing or archived; no lead was saved.',
      );

    /**
     * Opens the deal and records it; null when the lead does not qualify or
     * already has one.
     */
    const openDeal = async (
      lead: { contactStatus: ContactStatus; doNotContact: boolean; id: string; name: string },
      ref: string,
    ): Promise<null | string> => {
      if (lead.doNotContact || stageKeyForStatus(lead.contactStatus) !== DIAGNOSE_STAGE_KEY)
        return null;

      if (await hasAnyDeal(tx, lead.id)) return null;

      try {
        const deal = await createDeal(tx, {
          leadId: lead.id,
          title: lead.name,
          stageKey: DIAGNOSE_STAGE_KEY,
          source: 'prospecting',
        });

        await audit(tx, {
          entity: 'deal',
          entityId: deal.id,
          action: 'create',
          actor,
          diff: { leadId: lead.id, runId: input.runId, queuePosition: input.queuePosition },
        });
        out.dealsCreated.push({ ref, leadId: lead.id, dealId: deal.id });

        return deal.id;
      } catch (e) {
        // already has an open deal, or was marked "Não contatar" meanwhile: nothing to open
        if (e instanceof DealError && (e.code === 'OPEN_EXISTS' || e.code === 'DO_NOT_CONTACT'))
          return null;

        throw e;
      }
    };

    for (const l of input.leads) {
      const ref = l.placeId ?? l.name;
      const place = parseCityNeighborhood(l.regionLabel);

      if (!place) {
        out.skipped.push({ ref, reason: 'invalid_region' });
        continue;
      }

      const niche = nicheOf.get(l.nicheName)!;
      const phoneE164 = normalizePhone(l.phone);
      const nameNormalized = normalizeName(l.name);
      const region = await resolveRegion(tx, place);

      if (
        await isSuppressed(tx, {
          placeId: l.placeId,
          phoneE164,
          nameNormalized,
          regionLabel: region.label,
        })
      ) {
        out.skipped.push({ ref, reason: 'suppressed' });
        continue;
      }

      const byPlace = l.placeId
        ? (await tx.select().from(leads).where(eq(leads.placeId, l.placeId)))[0]
        : undefined;
      const byPhone =
        !byPlace && phoneE164
          ? (await tx.select().from(leads).where(eq(leads.phoneE164, phoneE164)))[0]
          : undefined;
      const byName =
        !byPlace && !byPhone
          ? (
              await tx
                .select()
                .from(leads)
                .where(and(eq(leads.nameNormalized, nameNormalized), eq(leads.regionId, region.id)))
            )[0]
          : undefined;
      const cur = byPlace ?? byPhone ?? byName;

      if (cur) {
        // another place_id on the same phone/name: it is another business, do not update
        if (!byPlace && l.placeId && cur.placeId && cur.placeId !== l.placeId) {
          out.skipped.push({ ref, reason: byPhone ? 'duplicate_phone' : 'duplicate_name' });
          continue;
        }

        if (cur.doNotContact) {
          out.skipped.push({ ref, reason: 'do_not_contact' });
          continue;
        }

        const patch = machinePatch(cur, l);
        const changed = changedFields(cur, patch);

        if (changed.length) {
          const derived = deriveFields({ ...cur, ...patch }, niche, scoreSettings);

          await tx
            .update(leads)
            .set({ ...patch, ...derived })
            .where(eq(leads.id, cur.id));
        }

        // the machine patch never touches the status, so `cur` is enough to decide
        const dealId = await openDeal(cur, ref);

        if (changed.length)
          await audit(tx, {
            entity: 'lead',
            entityId: cur.id,
            action: 'upsert_update',
            actor,
            diff: {
              runId: input.runId,
              queuePosition: input.queuePosition,
              fields: changed,
              ...(dealId ? { dealId } : {}),
            },
          });

        out.updated.push({ ref, id: cur.id, changed });
        continue;
      }

      const values: { name: string } & LeadValues = {
        name: l.name,
        placeId: l.placeId,
        phone: l.phone,
        address: l.address,
        mapsRating: rating(l.mapsRating),
        mapsReviews: l.mapsReviews,
        mapsUrl: l.mapsUrl,
        mapsCategory: l.mapsCategory,
        digitalSignals: l.digitalSignals,
        websiteUrl: l.websiteUrl,
        websiteStatus: l.websiteStatus,
        instagram: l.instagram,
        businessSummary: l.businessSummary,
        pitch: l.pitch,
        hasWhatsapp: l.hasWhatsapp,
        hasActiveAds: l.hasActiveAds,
        instagramActive: l.instagramActive,
      };
      const [row] = await tx
        .insert(leads)
        .values({
          ...(l.id ? { id: l.id } : {}),
          ...values,
          ...deriveFields(values, niche, scoreSettings),
          nicheId: niche.id,
          regionId: region.id,
          origin: l.origin ?? 'prospecting_automatic',
        })
        .returning({
          id: leads.id,
          contactStatus: leads.contactStatus,
          doNotContact: leads.doNotContact,
        });
      const dealId = await openDeal({ ...row!, name: l.name }, ref);

      await audit(tx, {
        entity: 'lead',
        entityId: row!.id,
        action: 'upsert_create',
        actor,
        diff: {
          runId: input.runId,
          queuePosition: input.queuePosition,
          ...(dealId ? { dealId } : {}),
        },
      });
      out.created.push({ ref, id: row!.id });
    }

    return out;
  });
}

/**
 * Machine fields only (SPEC 9.2.4): never status, notes, next action, priority,
 * session, DNC...
 */
function machinePatch(cur: typeof leads.$inferSelect, l: LeadInput): LeadValues {
  const p: LeadValues = {};

  // always updates (when the routine sent the value)
  if (l.mapsRating !== undefined) p.mapsRating = rating(l.mapsRating);

  if (l.mapsReviews !== undefined) p.mapsReviews = l.mapsReviews;

  if (l.mapsUrl !== undefined) p.mapsUrl = l.mapsUrl;

  if (l.address !== undefined) p.address = l.address;

  if (l.mapsCategory !== undefined) p.mapsCategory = l.mapsCategory;

  if (l.digitalSignals !== undefined) p.digitalSignals = l.digitalSignals;

  // fills in if empty
  if (l.websiteUrl && !cur.websiteUrl) p.websiteUrl = l.websiteUrl;

  if (l.instagram && !cur.instagram) p.instagram = l.instagram;

  if (l.businessSummary && !cur.businessSummary) p.businessSummary = l.businessSummary;

  if (l.pitch && !cur.pitch) p.pitch = l.pitch;

  if (l.placeId && !cur.placeId) p.placeId = l.placeId;

  // only while the site status is still unknown
  if (l.websiteStatus && cur.websiteStatus === 'unknown') p.websiteStatus = l.websiteStatus;

  return p;
}
