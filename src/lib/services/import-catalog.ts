import { eq } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { sha256 } from '@/lib/hash';
import { parseContactDate, parseDate, parseNumber } from '@/lib/leads/csv';
import { dncEvidence } from '@/lib/leads/dnc';
import { contactStatuses, statusLabel } from '@/lib/leads/labels';
import { issueOf, RowError, type RowIssue } from '@/lib/leads/row-error';
import { parseNichesCsv } from '@/lib/niches';
import { normalizeName, parseCityNeighborhood } from '@/lib/normalize';

import {
  emptyReport,
  ensureImportDeal,
  type ImportOptions,
  type ImportReport,
  inRollbackableTx,
  issuesOf,
} from './import';
import { resolveNiche, resolveRegion, updateLead } from './leads';

const { niches, regions, prospectingQueue, apiUsageLog, leads } = schema;

/**
 * Simple report of the catalog importers (no score, deals or history).
 */
export type CatalogReport = {
  /**
   * The known entries of `messages`, by code, for the interface to translate.
   */
  issues: Array<{ message: string } & RowIssue>;
  messages: string[];
} & Pick<ImportReport, 'created' | 'errors' | 'skipped' | 'unchanged' | 'updated'>;
const blank = (): CatalogReport => ({
  created: 0,
  updated: 0,
  unchanged: 0,
  skipped: 0,
  errors: 0,
  messages: [],
  issues: [],
});

/**
 * Adds an error (or a note, when it is a `RowError` built by the caller) to the
 * report: the pt-BR text always, plus the code when it is a known one.
 */
function report(rep: CatalogReport, e: unknown, line?: number): void {
  const text = (e as Error).message;
  const message = line === undefined ? text : `linha ${line}: ${text}`;
  const issue = issueOf(e);

  rep.messages.push(message);

  if (issue) rep.issues.push({ ...issue, line, message });
}

const changedKeys = (cur: object, next: object): string[] =>
  Object.entries(next)
    .filter(([k, v]) => ((cur as Record<string, unknown>)[k] ?? null) !== (v ?? null))
    .map(([k]) => k);

/**
 * Niches: creates the missing ones and updates the fields that changed. Never
 * invents ticket nem abertura.
 */
export async function importNiches(
  db: Db,
  csv: string,
  opts: Pick<ImportOptions, 'dryRun'>,
): Promise<CatalogReport> {
  const rep = blank();

  await inRollbackableTx(db, opts.dryRun, async (tx) => {
    for (const n of parseNichesCsv(csv)) {
      const cur = await resolveNiche(tx, n.name);

      if (!cur) {
        await tx.insert(niches).values(n);
        rep.created++;
      } else if (changedKeys(cur, n).length) {
        await tx.update(niches).set(n).where(eq(niches.id, cur.id));
        rep.updated++;
      } else rep.unchanged++;
    }
  });

  return rep;
}

/**
 * Cities/Regions: label "PR - Pato Branco" + the spreadsheet's city ID.
 */
export async function importRegions(
  db: Db,
  rows: Array<Record<string, string>>,
  opts: Pick<ImportOptions, 'dryRun'>,
): Promise<CatalogReport> {
  const rep = blank();

  await inRollbackableTx(db, opts.dryRun, async (tx) => {
    for (const [i, r] of rows.entries()) {
      const place = parseCityNeighborhood(r['Cidade']);
      const sheetId = r['ID da planilha']?.trim() || null;

      if (!place) {
        rep.errors++;
        report(rep, new RowError('invalidCity', String(r['Cidade'])), i + 2);
        continue;
      }

      const [cur] = await tx.select().from(regions).where(eq(regions.label, place.label));

      if (!cur) {
        await resolveRegion(tx, place, sheetId);
        rep.created++;
      } else if (sheetId && cur.sourceSheetId !== sheetId) {
        await tx.update(regions).set({ sourceSheetId: sheetId }).where(eq(regions.id, cur.id));
        rep.updated++;
      } else rep.unchanged++;
    }
  });

  return rep;
}

const QUEUE_STATUS = {
  'pendente': 'pending',
  'concluido': 'done',
  'sem resultados': 'done',
  'erro': 'error',
} as const;

/**
 * Queue: `position` = Ordem column; reimporting does not touch `sort_order`
 * (the user's reordering).
 */
export async function importQueue(
  db: Db,
  rows: Array<Record<string, string>>,
  opts: Pick<ImportOptions, 'dryRun'>,
): Promise<CatalogReport> {
  const rep = blank();

  await inRollbackableTx(db, opts.dryRun, async (tx) => {
    for (const [i, r] of rows.entries()) {
      try {
        const position = Math.round(parseNumber(r['Ordem'] ?? ''));
        const place = parseCityNeighborhood(r['Cidade']);

        if (!place) throw new RowError('invalidCity', String(r['Cidade']));

        const niche = await resolveNiche(tx, r['Nicho'] ?? '');

        if (!niche) throw new RowError('unknownNiche', String(r['Nicho']));

        const status = QUEUE_STATUS[normalizeName(r['Status'] ?? '') as keyof typeof QUEUE_STATUS];

        if (!status) throw new RowError('unknownStatus', String(r['Status']));

        const region = await resolveRegion(
          tx,
          place,
          r['ID da planilha da cidade']?.trim() || null,
        );
        const date = r['Data de execução']?.trim();
        const next = {
          regionId: region.id,
          nicheId: niche.id,
          status,
          executedAt: date ? parseContactDate(date) : null,
          leadsAdded: r['Leads adicionados']?.trim()
            ? Math.round(parseNumber(r['Leads adicionados']!))
            : 0,
          notes: r['Observações']?.trim() || null,
        };
        const [cur] = await tx
          .select()
          .from(prospectingQueue)
          .where(eq(prospectingQueue.position, position));

        if (!cur) {
          await tx.insert(prospectingQueue).values({ position, sortOrder: position, ...next });
          rep.created++;
        } else if (
          changedKeys(
            { ...cur, executedAt: cur.executedAt?.getTime() ?? null },
            { ...next, executedAt: next.executedAt?.getTime() ?? null },
          ).length
        ) {
          await tx
            .update(prospectingQueue)
            .set(next)
            .where(eq(prospectingQueue.position, position));
          rep.updated++;
        } else rep.unchanged++;
      } catch (e) {
        rep.errors++;
        report(rep, e, i + 2);
      }
    }
  });

  return rep;
}

/**
 * API usage: the first 4 rows of the tab carry the daily limit; the table
 * header starts at "Data". `rows` comes from the raw CSV (matrix). The run_id
 * is a hash of the content, so reimporting does not duplicate.
 */
export async function importApiUsage(
  db: Db,
  matrix: string[][],
  opts: Pick<ImportOptions, 'dryRun'>,
): Promise<CatalogReport> {
  const rep = blank();
  const head = matrix.findIndex((r) => r[0]?.trim() === 'Data');

  if (head < 0) throw new RowError('usageHeaderMissing');

  const limit = matrix.find((r) => normalizeName(r[0] ?? '').startsWith('limite diario'))?.[1];

  if (limit) report(rep, new RowError('dailyLimit', limit));

  await inRollbackableTx(db, opts.dryRun, async (tx) => {
    for (const [i, r] of matrix.slice(head + 1).entries()) {
      if (!r[0]?.trim()) continue;

      try {
        const [h, m] = (r[1] ?? '').trim().split(':');
        const order = r[2]?.trim();
        const values = {
          day: parseDate(r[0]),
          at: `${h!.padStart(2, '0')}:${m}:00`,
          queuePosition: order && order !== '-' ? Math.round(parseNumber(order)) : null,
          requests: Math.round(parseNumber(r[3] ?? '0')),
          leadsSaved: Math.round(parseNumber(r[4] ?? '0')),
          note: r[5]?.trim() || null,
        };
        const runId = `import:${sha256(JSON.stringify(values)).slice(0, 24)}`;
        const ins = await tx
          .insert(apiUsageLog)
          .values({ ...values, runId })
          .onConflictDoNothing({ target: apiUsageLog.runId })
          .returning({ id: apiUsageLog.id });

        if (ins.length) rep.created++;
        else rep.unchanged++;
      } catch (e) {
        rep.errors++;
        report(rep, e, head + i + 2);
      }
    }
  });

  return rep;
}

/**
 * Top leads overrides priority, session_url and status (the Top leads one wins)
 * and creates the deal of the equivalent stage when the lead has none (PLAN D4,
 * history source='import').
 */
export async function importTopLeads(
  db: Db,
  rows: Array<Record<string, string>>,
  opts: Pick<ImportOptions, 'dryRun'>,
): Promise<ImportReport> {
  const report = emptyReport();
  const byLabel = new Map(contactStatuses.map((s) => [normalizeName(statusLabel[s]), s]));

  await inRollbackableTx(db, opts.dryRun, async (tx) => {
    for (const [i, r] of rows.entries()) {
      const line = i + 2;
      const name = r['Lead'] ?? '';
      const done = (
        action: 'error' | 'unchanged' | 'update',
        reason?: string,
        changed?: string[],
        issues?: RowIssue[],
      ): void => {
        report.rows.push({ line, name, action, reason, changed, issues });

        if (action === 'update') report.updated++;
        else if (action === 'unchanged') report.unchanged++;
        else report.errors++;
      };

      try {
        const id = r['ID do lead']?.trim().toLowerCase();
        const [lead] = id ? await tx.select().from(leads).where(eq(leads.id, id)) : [];

        if (!lead) throw new RowError('leadNotInCrm');

        const status = byLabel.get(normalizeName(r['Status do contato'] ?? ''));

        if (!status) throw new RowError('unknownStatus', String(r['Status do contato']));

        const priority = r['Prioridade']?.trim() ? Math.round(parseNumber(r['Prioridade']!)) : null;
        const patch = {
          priority,
          sessionUrl: r['Link da sessão']?.trim() || null,
          contactStatus: status,
        };
        const changed = Object.entries(patch)
          .filter(([k, v]) => ((lead as Record<string, unknown>)[k] ?? null) !== v)
          .map(([k]) => k);
        const cur = changed.length ? await updateLead(tx, lead.id, patch) : lead;
        const before = report.deals;

        await ensureImportDeal(tx, cur, report);

        const evidence = dncEvidence({
          notes: [cur.notes, r['Observações']].join(' '),
          responseOrObjection: cur.responseOrObjection,
          nextAction: cur.nextAction,
        });

        if (evidence.length && ['lost', 'discarded'].includes(cur.contactStatus))
          report.dncCandidates.push({
            id: cur.id,
            name: cur.name,
            status: statusLabel[cur.contactStatus],
            evidence,
          });

        if (changed.length || report.deals > before) done('update', undefined, changed);
        else done('unchanged');
      } catch (e) {
        done('error', (e as Error).message, undefined, issuesOf(e));
      }
    }
  });

  return report;
}
