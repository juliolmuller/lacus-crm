'use client';

import { Columns3, Download, Filter, Plus, Save, Search, Upload, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { debounce, useQueryStates } from 'nuqs';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { deleteView, loadMoreLeads, saveView, updateInline } from '@/app/(app)/leads/actions';
import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { bareControl, Field, SelectField } from '@/components/ui/field';
import { leadSearchParams, type TableColumn, tableColumnIds } from '@/lib/leads/filters';
import { contactStatuses, type LeadOrigin, leadOrigins, websiteStatuses } from '@/lib/leads/labels';
import { type LeadListRow } from '@/lib/services/lead-list';
import { cn } from '@/lib/utils';

import { CreateLeadDialog } from './create-lead-dialog';
import { LeadsTable } from './leads-table';

interface Props {
  cursor: null | string;
  niches: Array<{ id: number; name: string }>;
  regions: Array<{ id: number; label: string }>;
  rows: LeadListRow[];
  thresholds: { green: number; yellow: number };
  total: number;
  views: Array<{ id: number; name: string; qs: string }>;
}

const canon = (qs: string | URLSearchParams): string => {
  const p = new URLSearchParams(qs);

  p.delete('lead');
  p.sort();

  return p.toString();
};

function MultiSelect<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  onChange: (v: T[]) => void;
  options: Array<{ label: string; value: T }>;
  value: T[];
}): React.JSX.Element {
  return (
    <details className="relative">
      <summary className={cn(bareControl, 'flex list-none items-center gap-1')}>
        {label}
        {value.length > 0 && (
          <span className="rounded-full bg-primary px-1.5 text-label text-primary-fg">
            {value.length}
          </span>
        )}
      </summary>
      <div className="absolute z-20 mt-1 flex max-h-72 min-w-48 flex-col gap-1 overflow-auto rounded-md border border-border-strong bg-surface-2 p-2 shadow-e2">
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2 text-body">
            <input
              type="checkbox"
              checked={value.includes(o.value)}
              onChange={(e) =>
                onChange(
                  e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value),
                )
              }
            />
            {o.label}
          </label>
        ))}
      </div>
    </details>
  );
}

export function LeadsView(p: Props): React.JSX.Element {
  const format = useFormat();
  const m = useMessages();
  const router = useRouter();
  const search = useSearchParams();
  const [pending, start] = useTransition();
  const [f, setF] = useQueryStates(leadSearchParams, { shallow: false, startTransition: start });
  const [draft, setDraft] = useState<null | string>(null); // text being edited; null = follows the URL
  const [showFilters, setShowFilters] = useState(false);
  const [creating, setCreating] = useState(search.get('novo') === '1'); // PWA shortcut
  const [saving, setSaving] = useState(false);
  const [viewName, setViewName] = useState('');

  const currentQs = canon(search);
  const filterQs = ((): string => {
    const q = new URLSearchParams(search);

    q.delete('lead');

    return q.toString();
  })();
  const active = p.views.find((v) => canon(v.qs) === currentQs);
  const exportQs = (sep: string): string => {
    const q = new URLSearchParams(search);

    q.delete('lead');
    q.set('sep', sep);

    return `/api/leads/export?${q}`;
  };
  const isMobile = (): boolean => window.matchMedia('(max-width: 767px)').matches;
  const open = (id: string): Promise<URLSearchParams> | void =>
    isMobile() ? router.push(`/leads/${id}`) : setF({ lead: id });
  const hasFilters = currentQs !== '';

  const band = (min: null | number, max: null | number): Promise<URLSearchParams> =>
    setF({ smin: min, smax: max });
  const bandValue =
    f.smin === p.thresholds.green && f.smax === null
      ? 'high'
      : f.smin === p.thresholds.yellow && f.smax === p.thresholds.green - 1
        ? 'mid'
        : f.smin === null && f.smax === p.thresholds.yellow - 1
          ? 'low'
          : '';

  return (
    <div
      className={cn('flex flex-col gap-3', pending && 'opacity-70 transition-opacity')}
      aria-busy={pending}
    >
      <nav
        aria-label={m.leads.list.savedViews}
        className="flex flex-wrap items-center gap-1 border-b border-border"
      >
        {[{ id: 0, name: m.leads.list.all, qs: '' }, ...p.views].map((v) => {
          const on = canon(v.qs) === currentQs;

          return (
            <span key={v.id} className="flex items-center">
              <Link
                href={v.qs ? `/leads?${v.qs}` : '/leads'}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  '-mb-px border-b-2 px-3 py-2 text-body',
                  on
                    ? 'border-primary text-text'
                    : 'border-transparent text-text-muted hover:text-text',
                )}
              >
                {v.name}
              </Link>
              {on && v.id > 0 && (
                <button
                  type="button"
                  aria-label={m.leads.list.deleteView(v.name)}
                  className="rounded p-1 text-text-subtle hover:bg-surface-3 hover:text-danger"
                  onClick={async () => {
                    await deleteView(v.id);
                    router.push('/leads');
                  }}
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              )}
            </span>
          );
        })}
      </nav>

      <div className="flex flex-wrap items-end gap-2">
        <div className="relative min-w-56 flex-1">
          <Search
            className="pointer-events-none absolute top-2.5 left-3 size-4 text-text-subtle"
            aria-hidden
          />
          <input
            type="search"
            aria-label={m.leads.list.search}
            placeholder={m.leads.list.searchPlaceholder}
            value={draft ?? f.q}
            onBlur={() => setDraft(null)}
            onChange={(e) => {
              setDraft(e.target.value);
              setF({ q: e.target.value || null }, { limitUrlUpdates: debounce(300) });
            }}
            className={cn(bareControl, 'h-9 w-full pl-9')}
          />
        </div>
        <MultiSelect
          label={m.leads.filter.status}
          options={contactStatuses.map((s) => ({ value: s, label: m.labels.status[s] }))}
          value={f.status}
          onChange={(v) => setF({ status: v.length ? v : null })}
        />
        <Button
          variant="secondary"
          size="sm"
          className="h-9"
          onClick={() => setShowFilters((s) => !s)}
          aria-expanded={showFilters}
        >
          <Filter className="size-4" aria-hidden /> {m.leads.list.filters}
        </Button>
        <details className="relative">
          <summary
            className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'h-9 list-none')}
          >
            <Columns3 className="size-4" aria-hidden /> {m.leads.list.columns}
          </summary>
          <div className="absolute right-0 z-20 mt-1 flex min-w-48 flex-col gap-1 rounded-md border border-border-strong bg-surface-2 p-2 shadow-e2">
            {tableColumnIds.map((c: TableColumn) => (
              <label key={c} className="flex items-center gap-2 text-body">
                <input
                  type="checkbox"
                  disabled={c === 'name'}
                  checked={f.cols.includes(c)}
                  onChange={(e) => {
                    const next = e.target.checked ? [...f.cols, c] : f.cols.filter((x) => x !== c);

                    setF({ cols: next.length === tableColumnIds.length ? null : next });
                  }}
                />
                {m.labels.tableColumn[c]}
              </label>
            ))}
          </div>
        </details>
        {hasFilters && !active && (
          <Button variant="ghost" size="sm" className="h-9" onClick={() => setSaving(true)}>
            <Save className="size-4" aria-hidden /> {m.leads.list.saveView}
          </Button>
        )}
        <details className="relative">
          <summary
            className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'h-9 list-none')}
          >
            <Download className="size-4" aria-hidden /> {m.leads.list.export}
          </summary>
          <div className="absolute right-0 z-20 mt-1 flex min-w-56 flex-col rounded-md border border-border-strong bg-surface-2 p-1 shadow-e2">
            <a className="rounded px-3 py-2 text-body hover:bg-surface-3" href={exportQs(';')}>
              {m.leads.list.csvSemicolon}
            </a>
            <a className="rounded px-3 py-2 text-body hover:bg-surface-3" href={exportQs(',')}>
              {m.leads.list.csvComma}
            </a>
          </div>
        </details>
        <Link
          href="/leads/import"
          className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'h-9')}
        >
          <Upload className="size-4" aria-hidden /> {m.leads.list.import}
        </Link>
        <Button size="sm" className="h-9" onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden /> {m.leads.list.new}
        </Button>
      </div>

      {showFilters && (
        <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField
            label={m.leads.filter.niche}
            value={f.niche ?? ''}
            onChange={(e) => setF({ niche: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">{m.leads.filter.allNiches}</option>
            {p.niches.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={m.leads.filter.region}
            value={f.region ?? ''}
            onChange={(e) => setF({ region: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">{m.leads.filter.allRegions}</option>
            {p.regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={m.leads.filter.scoreBand}
            value={bandValue}
            onChange={(e) =>
              e.target.value === 'high'
                ? band(p.thresholds.green, null)
                : e.target.value === 'mid'
                  ? band(p.thresholds.yellow, p.thresholds.green - 1)
                  : e.target.value === 'low'
                    ? band(null, p.thresholds.yellow - 1)
                    : band(null, null)
            }
          >
            <option value="">{m.leads.filter.allBands}</option>
            <option value="high">{m.leads.filter.bandHigh(p.thresholds.green)}</option>
            <option value="mid">
              {m.leads.filter.bandMid(p.thresholds.yellow, p.thresholds.green - 1)}
            </option>
            <option value="low">{m.leads.filter.bandLow(p.thresholds.yellow)}</option>
          </SelectField>
          <div className="flex flex-col gap-1.5">
            <span className="text-label">{m.leads.filter.site}</span>
            <MultiSelect
              label={m.leads.filter.choose}
              options={websiteStatuses.map((s) => ({ value: s, label: m.labels.site[s] }))}
              value={f.site}
              onChange={(v) => setF({ site: v.length ? v : null })}
            />
          </div>
          <SelectField
            label={m.labels.leadField.hasWhatsapp}
            value={f.wa ?? ''}
            onChange={(e) => setF({ wa: (e.target.value || null) as 'no' | 'yes' | null })}
          >
            <option value="">{m.leads.filter.any}</option>
            <option value="yes">{m.leads.filter.hasWhatsapp}</option>
            <option value="no">{m.leads.filter.noWhatsapp}</option>
          </SelectField>
          <SelectField
            label={m.leads.filter.doNotContact}
            value={f.dnc}
            onChange={(e) => setF({ dnc: e.target.value as 'hide' | 'only' | 'show' })}
          >
            <option value="hide">{m.leads.filter.dncHide}</option>
            <option value="show">{m.leads.filter.dncShow}</option>
            <option value="only">{m.leads.filter.dncOnly}</option>
          </SelectField>
          <SelectField
            label={m.leads.filter.deal}
            value={f.deal ?? ''}
            onChange={(e) => setF({ deal: (e.target.value || null) as 'none' | 'open' | null })}
          >
            <option value="">{m.leads.filter.any}</option>
            <option value="open">{m.leads.filter.dealOpen}</option>
            <option value="none">{m.leads.filter.dealNone}</option>
          </SelectField>
          <SelectField
            label={m.leads.filter.origin}
            value={f.origin ?? ''}
            onChange={(e) => setF({ origin: (e.target.value || null) as LeadOrigin | null })}
          >
            <option value="">{m.leads.filter.allOrigins}</option>
            {leadOrigins.map((o) => (
              <option key={o} value={o}>
                {m.labels.origin[o]}
              </option>
            ))}
          </SelectField>
          <Field
            label={m.leads.filter.from}
            type="date"
            value={f.from ?? ''}
            onChange={(e) => setF({ from: e.target.value || null })}
          />
          <Field
            label={m.leads.filter.to}
            type="date"
            value={f.to ?? ''}
            onChange={(e) => setF({ to: e.target.value || null })}
          />
          <label className="flex items-center gap-2 self-end pb-2 text-body">
            <input
              type="checkbox"
              checked={f.overdue}
              onChange={(e) => setF({ overdue: e.target.checked || null })}
            />
            {m.leads.filter.overdue}
          </label>
          {hasFilters && (
            <Link
              href="/leads"
              className="self-end pb-2 text-body text-primary underline-offset-4 hover:underline"
            >
              {m.leads.list.clearFilters}
            </Link>
          )}
        </div>
      )}

      <p className="text-label text-text-muted" aria-live="polite">
        {m.leads.list.count(p.total, format.number(p.total))}
      </p>

      <LeadsTable
        key={filterQs + f.sort + f.dir}
        initialRows={p.rows}
        initialCursor={p.cursor}
        qs={filterQs}
        columns={f.cols as TableColumn[]}
        sort={f.sort}
        dir={f.dir}
        onSort={(s) => setF({ sort: s, dir: f.sort === s && f.dir === 'desc' ? 'asc' : 'desc' })}
        onOpen={open}
        loadMore={loadMoreLeads}
        update={updateInline}
      />

      <CreateLeadDialog
        open={creating}
        onClose={() => setCreating(false)}
        niches={p.niches}
        regions={p.regions.map((r) => r.label)}
      />
      <Dialog
        open={saving}
        onClose={() => setSaving(false)}
        title={m.leads.list.saveView}
        description={m.leads.list.saveViewHint}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();

            const r = await saveView(viewName, canon(search));

            if (r.ok) {
              toast.success(m.leads.list.viewSaved);
              setSaving(false);
              setViewName('');
              router.refresh();
            } else toast.error(r.error);
          }}
        >
          <Field
            label={m.leads.list.viewName}
            value={viewName}
            onChange={(e) => setViewName(e.target.value)}
            maxLength={40}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setSaving(false)}>
              {m.common.cancel}
            </Button>
            <Button type="submit">{m.common.save}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
