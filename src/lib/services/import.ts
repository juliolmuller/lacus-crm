import { and, eq, is, or, TransactionRollbackError } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { type ErrorKey } from '@/lib/i18n/messages/errors';
import { type RowIssueCode } from '@/lib/i18n/messages/row-issues';
import { parseLeadRow } from '@/lib/leads/csv';
import { dncEvidence } from '@/lib/leads/dnc';
import { type ContactStatus, type LeadOrigin, statusLabel } from '@/lib/leads/labels';
import { issueOf, RowError, type RowIssue } from '@/lib/leads/row-error';
import { normalizeName, parseCityNeighborhood } from '@/lib/normalize';

import { createDeal, hasAnyDeal, stageKeyForStatus } from './deals';
import { DomainError } from './domain-error';
import { changedFields, createLead, type LeadValues, resolveRegion, updateLead } from './leads';

const { leads, niches, interactions } = schema;

export interface ImportOptions {
  dryRun: boolean;
  insertOnly: boolean;
  /**
   * Origin of leads created without the Origem column on the row.
   */
  origin?: LeadOrigin;
}
export interface RowOutcome {
  action: 'create' | 'error' | 'skip' | 'unchanged' | 'update';
  changed?: string[];
  /**
   * Rule error of a service (`m.errors`).
   */
  errorKey?: ErrorKey;
  /**
   * Why, by code, for the interface to translate. An unexpected error has
   * neither `issues` nor `errorKey`, only `reason`.
   */
  issues?: RowIssue[];
  line: number;
  name: string;
  reason?: string;
}
export interface ImportReport {
  created: number;
  deals: number;
  dncCandidates: Array<{ evidence: string[]; id: string; name: string; status: string }>;
  errors: number;
  interactions: number;
  newRegions: string[];
  rows: RowOutcome[];
  scoreDivergences: Array<{ computed: number; line: number; name: string; sheet: number }>;
  skipped: number;
  ticketMismatches: Array<{ line: number; name: string; niche: null | string; sheet: string }>;
  unchanged: number;
  updated: number;
}

export const emptyReport = (): ImportReport => ({
  created: 0,
  updated: 0,
  unchanged: 0,
  skipped: 0,
  errors: 0,
  deals: 0,
  interactions: 0,
  rows: [],
  scoreDivergences: [],
  ticketMismatches: [],
  newRegions: [],
  dncCandidates: [],
});

/**
 * Dry-run = the same import, in a transaction that is rolled back at the end.
 */
export async function inRollbackableTx<T>(
  db: Db,
  dryRun: boolean,
  fn: (tx: Db) => Promise<T>,
): Promise<T> {
  let result!: T;

  try {
    await db.transaction(async (tx) => {
      result = await fn(tx);

      if (dryRun) tx.rollback();
    });
  } catch (e) {
    // `is` compares the entityKind: `instanceof` fails if the bundler duplicates drizzle-orm
    if (!is(e, TransactionRollbackError)) throw e;
  }

  return result;
}

const CHANNEL_TYPE: Record<string, 'call' | 'email' | 'in_person' | 'instagram_dm' | 'whatsapp'> = {
  whatsapp: 'whatsapp',
  ligacao: 'call',
  telefone: 'call',
  ligar: 'call',
  email: 'email',
  instagram: 'instagram_dm',
  presencial: 'in_person',
};

async function ensureHistory(
  tx: Db,
  lead: typeof leads.$inferSelect,
  report: ImportReport,
): Promise<void> {
  if (lead.lastContactAt) {
    const [has] = await tx
      .select({ id: interactions.id })
      .from(interactions)
      .where(
        and(
          eq(interactions.leadId, lead.id),
          eq(interactions.createdBy, 'import'),
          eq(interactions.occurredAt, lead.lastContactAt),
        ),
      )
      .limit(1);

    if (!has) {
      const channel = lead.channel?.trim() ?? '';

      await tx.insert(interactions).values({
        leadId: lead.id,
        type: CHANNEL_TYPE[normalizeName(channel)] ?? 'note',
        direction: 'outbound',
        summary:
          [channel && `Contato por ${channel}`, lead.responseOrObjection].filter(Boolean).join(': ')
          || 'Contato importado da planilha',
        occurredAt: lead.lastContactAt,
        createdBy: 'import',
      });
      report.interactions++;
    }
  }
}

/**
 * Import deal (D4 and SPEC 6.2): only if the lead has none yet.
 */
export async function ensureImportDeal(
  tx: Db,
  lead: typeof leads.$inferSelect,
  report: ImportReport,
): Promise<void> {
  const stageKey = stageKeyForStatus(lead.contactStatus);

  if (!stageKey || lead.doNotContact) return;

  if (await hasAnyDeal(tx, lead.id)) return;

  const d = await createDeal(tx, {
    leadId: lead.id,
    title: lead.name,
    stageKey,
    value: lead.proposalValue,
    source: 'import',
  });

  if (d) report.deals++;
}

/**
 * Why a row failed: the text for the API and, when known, what the interface
 * translates.
 */
export const rowFailure = (e: unknown): Pick<RowOutcome, 'errorKey' | 'issues' | 'reason'> => {
  const issue = issueOf(e);

  return {
    reason: (e as Error).message,
    issues: issue && [issue],
    errorKey: e instanceof DomainError ? e.key : undefined,
  };
};

const skipped = (
  code: RowIssueCode,
  ...params: string[]
): { action: 'skip'; issues: RowIssue[]; reason: string } => {
  const { issue, message } = new RowError(code, ...params);

  return { action: 'skip', reason: message, issues: [issue] };
};

const NEEDS_DEAL: ContactStatus[] = ['negotiating', 'client', 'lost'];

/**
 * Imports the rows (canonical headers) of the Leads tab. Each row runs in a
 * SAVEPOINT.
 */
export async function importLeads(
  db: Db,
  rows: Array<Record<string, string>>,
  opts: ImportOptions,
): Promise<ImportReport> {
  const report = emptyReport();

  await inRollbackableTx(db, opts.dryRun, async (tx) => {
    const allNiches = await tx.select().from(niches);
    const nicheByName = new Map(allNiches.map((n) => [normalizeName(n.name), n]));
    const known = new Set(
      (await tx.select({ l: schema.regions.label }).from(schema.regions)).map((r) => r.l),
    );

    for (const [i, raw] of rows.entries()) {
      const line = i + 2; // row 1 = header
      const p = parseLeadRow(raw);
      const name = String(p.values.name ?? raw['Nome do negócio'] ?? '').trim();
      const done = (r: Omit<RowOutcome, 'line' | 'name'>): void => {
        report.rows.push({ line, name, ...r });

        if (r.action === 'create') report.created++;
        else if (r.action === 'update') report.updated++;
        else if (r.action === 'unchanged') report.unchanged++;
        else if (r.action === 'skip') report.skipped++;
        else report.errors++;
      };

      if (p.errors.length) {
        done({ action: 'error', reason: p.errors.join('; '), issues: p.issues });
        continue;
      }

      try {
        const outcome = await tx.transaction(async (sp) => {
          const id = p.values.id as string | undefined;
          const placeId = p.values.placeId as null | string | undefined;
          const [existing] =
            id || placeId
              ? await sp
                  .select()
                  .from(leads)
                  .where(
                    or(
                      id ? eq(leads.id, id) : undefined,
                      placeId ? eq(leads.placeId, placeId) : undefined,
                    ),
                  )
                  .limit(1)
              : [];
          const niche = p.nicheName
            ? (nicheByName.get(normalizeName(p.nicheName)) ?? null)
            : undefined;

          if (niche === null) throw new RowError('unknownNiche', p.nicheName ?? '');

          let regionId: number | undefined;

          if (p.place) {
            const place = parseCityNeighborhood(p.place);

            if (!place) throw new RowError('invalidPlace', p.place);

            if (!known.has(place.label)) {
              known.add(place.label);
              report.newRegions.push(place.label);
            }

            regionId = (await resolveRegion(sp, place)).id;
          }

          const { id: _id, ...values } = p.values;
          const data = values as LeadValues; // `origin` only exists if the row carried the column

          let lead: typeof leads.$inferSelect;
          let result: Omit<RowOutcome, 'line' | 'name'>;

          if (existing) {
            if (opts.insertOnly) return { r: skipped('alreadyExists') };

            // Top leads wins on status: a prioritized lead (priority set) does not go back to the Leads tab status
            if (existing.priority !== null) delete data.contactStatus;

            const patch: { nicheId?: number; regionId?: number } & LeadValues = {
              ...data,
              ...(niche ? { nicheId: niche.id } : {}),
              ...(regionId ? { regionId } : {}),
            };
            const changed = changedFields(existing, patch);

            if (changed.length) {
              lead = await updateLead(sp, existing.id, patch);
              result = { action: 'update', changed };
            } else {
              lead = existing;
              result = { action: 'unchanged' };
            }
          } else {
            if (!name) throw new RowError('nameRequired');

            if (!niche) throw new RowError('nicheRequired');

            if (!regionId) throw new RowError('placeRequired');

            const created = await createLead(sp, {
              values: { ...data, id, name, origin: data.origin ?? opts.origin ?? 'unknown' } as {
                name: string;
              } & LeadValues,
              nicheId: niche.id,
              regionId,
            });

            if (!created.ok) {
              if (created.reason === 'suppressed') return { r: skipped('suppressed') };

              const [d] = created.duplicates;

              return { r: skipped('duplicate', d!.name, d!.reasons.join(', ')) };
            }

            lead = created.lead;
            result = { action: 'create' };
          }

          await ensureHistory(sp, lead, report);

          if (NEEDS_DEAL.includes(lead.contactStatus) || lead.proposalValue !== null)
            await ensureImportDeal(sp, lead, report);

          return { r: result, lead, niche };
        });

        done(outcome.r);

        if ('lead' in outcome && outcome.lead) {
          const { lead } = outcome;
          const nicheRow = allNiches.find((n) => n.id === lead.nicheId) ?? null;

          if (p.sheetScore !== null && p.sheetScore !== undefined && p.sheetScore !== lead.score)
            report.scoreDivergences.push({ line, name, sheet: p.sheetScore, computed: lead.score });

          if (p.ticket !== undefined && p.ticket !== (nicheRow?.ticket ?? null))
            report.ticketMismatches.push({
              line,
              name,
              sheet: p.ticket ?? '',
              niche: nicheRow?.ticket ?? null,
            });

          const evidence = dncEvidence(lead);

          if (evidence.length && ['lost', 'discarded'].includes(lead.contactStatus))
            report.dncCandidates.push({
              id: lead.id,
              name: lead.name,
              status: statusLabel[lead.contactStatus],
              evidence,
            });
        }
      } catch (e) {
        done({ action: 'error', ...rowFailure(e) });
      }
    }
  });

  return report;
}
