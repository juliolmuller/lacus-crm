'use client';

import { useRouter } from 'next/navigation';
import { useId, useTransition } from 'react';
import { toast } from 'sonner';

import { updateLeadAction } from '@/app/(app)/leads/actions';
import { useInputHint, useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Field, SelectField, TextareaField } from '@/components/ui/field';
import { COLUMNS } from '@/lib/leads/csv';
import {
  contactStatuses,
  leadOrigins,
  originLabel,
  siteLabel,
  statusLabel,
  ticketLabel,
  websiteStatuses,
} from '@/lib/leads/labels';
import { leadFieldName } from '@/lib/leads/row-error';

interface Props {
  /**
   * Read-only metadata (source spreadsheet, dates...).
   */
  meta: Array<{ label: string; value: string }>;
  niches: string[];
  regions: string[];
  /**
   * Spreadsheet header → value (the same format as the export).
   */
  row: Record<string, string>;
}

/**
 * Data tab: the 40 editable fields. The server-side conversion is the same as
 * the CSV import: field names and option values are the pt-BR spreadsheet ones
 * in every language, and money and dates are typed in the Brazilian format
 * (docs/DECISIONS.md "Runtime language").
 */
export function LeadDataForm({ row, niches, regions, meta }: Props): React.JSX.Element {
  const m = useMessages();
  const hint = useInputHint();
  const router = useRouter();
  const [pending, start] = useTransition();
  const listId = useId();
  const readOnly = new Set(['id', 'score', 'ticket']);
  // read-only: the row brings the pt-BR name
  const ticketText = (v: string): string => {
    const key = (['high', 'medium', 'low'] as const).find((k) => ticketLabel[k] === v);

    return key ? m.labels.ticket[key] : v;
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();

        const fd = new FormData(e.currentTarget);

        start(async () => {
          const r = await updateLeadAction(row['ID']!, fd);

          if (r.ok) {
            toast.success(m.leads.data.saved);
            router.refresh();
          } else toast.error(r.error);
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {COLUMNS.map((c) => {
          const v = row[c.label] ?? '';
          const label = leadFieldName(m, c.key);
          const common = { name: c.label, label, defaultValue: v };

          if (readOnly.has(c.kind))
            return (
              <Field
                key={c.label}
                label={label}
                defaultValue={c.kind === 'ticket' ? ticketText(v) : v}
                readOnly
                tabIndex={-1}
              />
            );

          switch (c.kind) {
            case 'bool':
              return (
                <SelectField key={c.label} {...common}>
                  <option value="">{m.leads.no}</option>
                  <option value="Sim">{m.leads.yes}</option>
                </SelectField>
              );
            case 'boolNull':
              return (
                <SelectField key={c.label} {...common}>
                  <option value="">{m.leads.notInformed}</option>
                  <option value="Sim">{m.leads.yes}</option>
                  <option value="Não">{m.leads.no}</option>
                </SelectField>
              );
            case 'date':
            case 'datetime':
              return (
                <Field
                  key={c.label}
                  {...common}
                  placeholder={m.leads.data.datePlaceholder}
                  help={hint.date}
                />
              );
            case 'int':
              return <Field key={c.label} {...common} inputMode="numeric" help={hint.integer} />;
            case 'long':
              return <TextareaField key={c.label} {...common} className="sm:col-span-2" />;
            case 'money':
              return <Field key={c.label} {...common} inputMode="decimal" help={hint.money} />;
            case 'niche':
              return (
                <SelectField key={c.label} {...common}>
                  {niches.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </SelectField>
              );
            case 'origin':
              return (
                <SelectField key={c.label} {...common}>
                  {leadOrigins.map((o) => (
                    <option key={o} value={originLabel[o]}>
                      {m.labels.origin[o]}
                    </option>
                  ))}
                </SelectField>
              );
            case 'place':
              return (
                <Field key={c.label} {...common} list={listId} help={m.leads.data.placeHelp} />
              );
            case 'rating':
              return <Field key={c.label} {...common} inputMode="decimal" />;
            case 'site':
              return (
                <SelectField key={c.label} {...common}>
                  {websiteStatuses.map((s) => (
                    <option key={s} value={s === 'unknown' ? '' : siteLabel[s]}>
                      {m.labels.site[s]}
                    </option>
                  ))}
                </SelectField>
              );
            case 'status':
              return (
                <SelectField key={c.label} {...common}>
                  {contactStatuses.map((s) => (
                    <option key={s} value={statusLabel[s]}>
                      {m.labels.status[s]}
                    </option>
                  ))}
                </SelectField>
              );
            default:
              return <Field key={c.label} {...common} />;
          }
        })}
      </div>
      <datalist id={listId}>
        {regions.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
      <dl className="grid gap-x-6 gap-y-1 rounded-lg border border-border bg-surface-2 p-3 text-body sm:grid-cols-2">
        {meta.map((o) => (
          <div key={o.label} className="flex justify-between gap-3">
            <dt className="text-text-muted">{o.label}</dt>
            <dd className="min-w-0 truncate text-right">{o.value || '—'}</dd>
          </div>
        ))}
      </dl>
      <div className="sticky bottom-0 flex justify-end border-t border-border bg-surface-1 py-3">
        <Button type="submit" loading={pending}>
          {m.leads.data.submit}
        </Button>
      </div>
    </form>
  );
}
