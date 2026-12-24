'use client';

import { ArrowLeft, Download, FileUp } from 'lucide-react';
import Link from 'next/link';
import Papa from 'papaparse';
import { useState } from 'react';
import { toast } from 'sonner';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/field';
import { autoMapHeaders, COLUMNS, LABELS } from '@/lib/leads/csv';
import { type LeadOrigin, leadOrigins } from '@/lib/leads/labels';
import { leadFieldName, rowIssueText } from '@/lib/leads/row-error';
import { type ImportReport, type RowOutcome } from '@/lib/services/import';
import { type CatalogReport } from '@/lib/services/import-catalog';

const KINDS = ['leads', 'nichos', 'cidades', 'fila', 'uso-api', 'top-leads'] as const;
type Kind = (typeof KINDS)[number];
type Report = Partial<CatalogReport> & Partial<ImportReport>;

function download(name: string, rows: string[][]): void {
  const csv = `\uFEFF${Papa.unparse(rows, { delimiter: ';', quotes: true })}`;
  const a = document.createElement('a');

  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/**
 * Import in 4 steps: file → mapping → dry-run → confirmation.
 */
export function ImportWizard({
  defaultInsertOnly,
}: {
  defaultInsertOnly: boolean;
}): React.JSX.Element {
  const m = useMessages();
  const [kind, setKind] = useState<Kind>('leads');
  const [file, setFile] = useState<File>();
  const [mapping, setMapping] = useState<Record<string, null | string>>({});
  const [insertOnly, setInsertOnly] = useState(defaultInsertOnly);
  const [origin, setOrigin] = useState<LeadOrigin>('unknown');
  const [report, setReport] = useState<Report>();
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function pick(f: File | undefined): Promise<void> {
    setReport(undefined);
    setDone(false);

    if (!f) return setFile(undefined);

    const head = await new Promise<string[]>((res) =>
      Papa.parse<string[]>(f, { preview: 1, complete: (r) => res(r.data[0] ?? []) }),
    );

    setMapping(autoMapHeaders(head.map((h) => h.replace(/^\uFEFF/, ''))));
    setFile(f); // only after the mapping: the simulate button depends on it
  }

  async function run(dryRun: boolean): Promise<void> {
    if (!file) return;

    setBusy(true);

    const fd = new FormData();

    fd.set('file', file);
    fd.set('kind', kind);
    fd.set('dryRun', dryRun ? '1' : '0');
    fd.set('insertOnly', insertOnly ? '1' : '0');

    if (kind === 'leads') {
      fd.set('mapping', JSON.stringify(mapping));
      fd.set('origin', origin);
    }

    try {
      const res = await fetch('/api/leads/import', { method: 'POST', body: fd });
      const body = await res.json();

      if (!res.ok) throw new Error(body.error ?? m.leadImport.failed);

      setReport(body);
      setDone(!dryRun);

      if (!dryRun) toast.success(m.leadImport.done);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const rows = report?.rows ?? [];
  const mapped = Object.values(mapping).filter(Boolean) as string[];
  /**
   * The known problems by code; what the app did not foresee keeps its raw
   * text.
   */
  const detailOf = (r: RowOutcome): string =>
    r.issues
      ? r.issues.map((i) => rowIssueText(m, i)).join('; ')
      : r.errorKey
        ? m.errors[r.errorKey]
        : r.reason
          ? m.leadImport.unexpected(r.reason)
          : (r.changed?.map((k) => leadFieldName(m, k)).join(', ') ?? '');
  const messageText = (message: string): string => {
    const issue = report?.issues?.find((i) => i.message === message);

    if (!issue) return m.leadImport.unexpected(message);

    const text = rowIssueText(m, issue);

    return issue.line === undefined ? text : m.leadImport.atLine(issue.line, text);
  };
  const missing = LABELS.filter((h) => !mapped.includes(h));

  return (
    <section className="flex max-w-4xl flex-col gap-6">
      <Link
        href="/leads"
        className="inline-flex items-center gap-1 text-body text-text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden /> Leads
      </Link>
      <h1 className="text-page">{m.leadImport.heading}</h1>

      <ol className="flex flex-col gap-6">
        <li className="flex flex-col gap-3">
          <h2 className="text-section">{m.leadImport.file}</h2>
          <SelectField
            label={m.leadImport.kind}
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as Kind);
              setReport(undefined);
            }}
          >
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {m.leadImport.kinds[k]}
              </option>
            ))}
          </SelectField>
          <label className="flex items-center gap-2 rounded-md border border-dashed border-border-strong bg-surface-1 p-4 text-body hover:bg-surface-2">
            <FileUp className="size-5 text-text-muted" aria-hidden />
            <span>{file ? file.name : m.leadImport.chooseFile}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              aria-label={m.leadImport.fileLabel}
              onChange={(e) => pick(e.target.files?.[0])}
            />
          </label>
        </li>

        {file && kind === 'leads' && (
          <li className="flex flex-col gap-3">
            <h2 className="text-section">{m.leadImport.mapping}</h2>
            <p className="text-body text-text-muted">
              {m.leadImport.mappingHint}
              {missing.length > 0 && ` ${m.leadImport.missingColumns(missing.length)}`}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.keys(mapping).map((h) => (
                <SelectField
                  key={h}
                  label={m.leadImport.column(h)}
                  value={mapping[h] ?? ''}
                  onChange={(e) => setMapping((prev) => ({ ...prev, [h]: e.target.value || null }))}
                >
                  <option value="">{m.leadImport.ignore}</option>
                  {COLUMNS.map((c) => (
                    <option key={c.key} value={c.label}>
                      {leadFieldName(m, c.key)}
                    </option>
                  ))}
                </SelectField>
              ))}
            </div>
            <SelectField
              label={m.leadImport.origin}
              value={origin}
              onChange={(e) => setOrigin(e.target.value as LeadOrigin)}
              help={m.leadImport.originHelp}
            >
              {leadOrigins.map((o) => (
                <option key={o} value={o}>
                  {m.labels.origin[o]}
                </option>
              ))}
            </SelectField>
            <label className="flex items-start gap-2 text-body">
              <input
                type="checkbox"
                checked={insertOnly}
                onChange={(e) => setInsertOnly(e.target.checked)}
                className="mt-1"
              />
              <span>
                {m.leadImport.insertOnly}
                <span className="block text-label text-text-muted">
                  {m.leadImport.insertOnlyHint}
                </span>
              </span>
            </label>
          </li>
        )}

        {file && (
          <li className="flex flex-col gap-3">
            <h2 className="text-section">{m.leadImport.simulation(kind === 'leads' ? 3 : 2)}</h2>
            <div>
              <Button variant="secondary" loading={busy && !done} onClick={() => run(true)}>
                {m.leadImport.simulate}
              </Button>
            </div>
          </li>
        )}
      </ol>

      {report && (
        <div className="flex flex-col gap-4" aria-live="polite">
          <h2 className="text-section">{done ? m.leadImport.result : m.leadImport.preview}</h2>
          <ul className="flex flex-wrap gap-2">
            <li>
              <Badge tone="success">{m.leadImport.created(report.created ?? 0)}</Badge>
            </li>
            <li>
              <Badge tone="primary">{m.leadImport.updated(report.updated ?? 0)}</Badge>
            </li>
            <li>
              <Badge>{m.leadImport.unchanged(report.unchanged ?? 0)}</Badge>
            </li>
            <li>
              <Badge tone="warning">{m.leadImport.skipped(report.skipped ?? 0)}</Badge>
            </li>
            <li>
              <Badge tone="danger">{m.leadImport.errors(report.errors ?? 0)}</Badge>
            </li>
            {report.deals ? (
              <li>
                <Badge>{m.leadImport.deals(report.deals)}</Badge>
              </li>
            ) : null}
            {report.interactions ? (
              <li>
                <Badge>{m.leadImport.interactions(report.interactions)}</Badge>
              </li>
            ) : null}
          </ul>
          {report.scoreDivergences && report.scoreDivergences.length > 0 && (
            <p className="text-body">
              {m.leadImport.scoreDivergences(
                report.scoreDivergences.length,
                report.scoreDivergences
                  .slice(0, 5)
                  .map((d) => `${d.name} (${d.sheet} → ${d.computed})`)
                  .join('; '),
              )}
            </p>
          )}
          {report.ticketMismatches && report.ticketMismatches.length > 0 && (
            <p className="text-body">
              {m.leadImport.ticketMismatches(report.ticketMismatches.length)}
            </p>
          )}
          {report.newRegions && report.newRegions.length > 0 && (
            <p className="text-body">{m.leadImport.newRegions(report.newRegions.join(', '))}</p>
          )}
          {report.messages && report.messages.length > 0 && (
            <ul className="text-body text-text-muted">
              {report.messages.slice(0, 10).map((message) => (
                <li key={message}>{messageText(message)}</li>
              ))}
            </ul>
          )}
          {rows.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-table">
                <caption className="sr-only">{m.leadImport.rowsCaption}</caption>
                <thead className="bg-surface-2 text-left text-label text-text-muted">
                  <tr>
                    <th className="p-2">{m.leadImport.line}</th>
                    <th className="p-2">{m.leadImport.name}</th>
                    <th className="p-2">{m.leadImport.action}</th>
                    <th className="p-2">{m.leadImport.detail}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 20).map((r) => (
                    <tr key={r.line} className="border-t border-border">
                      <td className="tabular p-2">{r.line}</td>
                      <td className="p-2">{r.name}</td>
                      <td className="p-2">{m.leadImport.actions[r.action]}</td>
                      <td className="p-2 text-text-muted">{detailOf(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {rows.length > 0 && (
              <Button
                variant="secondary"
                onClick={() =>
                  download(m.leadImport.reportFile, [
                    [
                      m.leadImport.line,
                      m.leadImport.name,
                      m.leadImport.action,
                      m.leadImport.detail,
                    ],
                    ...rows.map((r) => [
                      String(r.line),
                      r.name,
                      m.leadImport.actions[r.action],
                      detailOf(r),
                    ]),
                  ])
                }
              >
                <Download className="size-4" aria-hidden /> {m.leadImport.download}
              </Button>
            )}
            {!done && (
              <Button
                loading={busy}
                disabled={
                  (report.errors ?? 0) > 0 && (report.created ?? 0) + (report.updated ?? 0) === 0
                }
                onClick={() => run(false)}
              >
                {m.leadImport.confirm}
              </Button>
            )}
            {done && (
              <Link
                href="/leads"
                className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-body font-medium text-primary-fg hover:bg-primary-hover"
              >
                {m.leadImport.viewLeads}
              </Link>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
