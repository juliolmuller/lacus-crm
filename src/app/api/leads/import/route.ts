import Papa from 'papaparse';
import { z } from 'zod';

import { requireOwner } from '@/lib/auth/dal';
import { getDb } from '@/lib/db';
import { getMessages } from '@/lib/i18n/server';
import { applyMapping } from '@/lib/leads/csv';
import { leadOrigins } from '@/lib/leads/labels';
import { issueOf, rowIssueText } from '@/lib/leads/row-error';
import { DomainError } from '@/lib/services/domain-error';
import { importLeads } from '@/lib/services/import';
import * as cat from '@/lib/services/import-catalog';

export const dynamic = 'force-dynamic';
const MAX_BYTES = 10 * 1024 * 1024;

const form = z.object({
  kind: z.enum(['leads', 'nichos', 'cidades', 'fila', 'uso-api', 'top-leads']),
  dryRun: z.enum(['0', '1']),
  insertOnly: z.enum(['0', '1']).default('0'),
  mapping: z.string().optional(),
  origin: z.enum(leadOrigins).default('unknown'),
});

/**
 * Dry-run (dryRun=1) and real import. The file is read in memory and nothing is
 * sent out.
 */
export async function POST(req: Request): Promise<Response> {
  const m = await getMessages();

  try {
    await requireOwner();
  } catch {
    return Response.json({ error: m.errors.unauthorized }, { status: 401 });
  }

  const fd = await req.formData();
  const file = fd.get('file');
  const parsed = form.safeParse(
    Object.fromEntries([...fd.entries()].filter(([k]) => k !== 'file')),
  );

  if (!(file instanceof File) || !parsed.success)
    return Response.json({ error: m.leadImport.invalidRequest }, { status: 400 });

  if (file.size > MAX_BYTES)
    return Response.json({ error: m.leadImport.tooLarge }, { status: 413 });

  const text = (await file.text()).replace(/^\ufeff/, '');
  const { kind, dryRun: dry, insertOnly, mapping, origin } = parsed.data;
  const dryRun = dry === '1';
  const db = getDb();
  const table = (): Array<Record<string, string>> =>
    Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true }).data;

  try {
    switch (kind) {
      case 'cidades':
        return Response.json(await cat.importRegions(db, table(), { dryRun }));
      case 'fila':
        return Response.json(await cat.importQueue(db, table(), { dryRun }));
      case 'leads': {
        const map = mapping ? (JSON.parse(mapping) as Record<string, null | string>) : {};
        const rows = table().map((r) => applyMapping(r, map));

        return Response.json(
          await importLeads(db, rows, {
            dryRun,
            insertOnly: insertOnly === '1',
            origin,
          }),
        );
      }
      case 'nichos':
        return Response.json(await cat.importNiches(db, text, { dryRun }));
      case 'top-leads':
        return Response.json(await cat.importTopLeads(db, table(), { dryRun }));
      case 'uso-api':
        return Response.json(
          await cat.importApiUsage(db, Papa.parse<string[]>(text).data, { dryRun }),
        );
    }
  } catch (e) {
    const issue = issueOf(e);

    return Response.json(
      {
        error: issue
          ? rowIssueText(m, issue)
          : e instanceof DomainError
            ? m.errors[e.key]
            : m.leadImport.unexpected((e as Error).message),
      },
      { status: 422 },
    );
  }
}
