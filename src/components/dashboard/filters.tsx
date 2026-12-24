'use client';

import { useQueryStates } from 'nuqs';
import { useTransition } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { SelectField } from '@/components/ui/field';
import { dashboardSearchParams, PERIODS } from '@/lib/dashboard/filters';
import { cn } from '@/lib/utils';

/**
 * Period, niche, region and the "include postponed deals" toggle, all in the
 * URL (nuqs): changing one recomputes the aggregations on the server.
 */
export function DashboardFilters({
  niches,
  regions,
}: {
  niches: Array<{ id: number; name: string }>;
  regions: Array<{ id: number; label: string }>;
}): React.JSX.Element {
  const m = useMessages();
  const [pending, start] = useTransition();
  const [f, set] = useQueryStates(dashboardSearchParams, {
    shallow: false,
    startTransition: start,
  });

  return (
    <div
      className="flex flex-wrap items-end gap-x-4 gap-y-3"
      aria-busy={pending}
      data-testid="dashboard-filters"
    >
      <div
        role="group"
        aria-label={m.dashboard.filters.period}
        className="flex rounded-md border border-border-strong"
      >
        {PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={f.period === p}
            onClick={() => set({ period: p })}
            className={cn(
              'min-h-9 px-3 text-body first:rounded-l-md last:rounded-r-md',
              f.period === p ? 'bg-primary text-primary-fg' : 'text-text-muted hover:bg-surface-3',
            )}
          >
            {m.labels.period[p]}
          </button>
        ))}
      </div>
      <SelectField
        label={m.dashboard.filters.niche}
        className="w-full sm:w-48"
        value={f.niche ?? ''}
        onChange={(e) => set({ niche: e.target.value ? Number(e.target.value) : null })}
      >
        <option value="">{m.dashboard.filters.allNiches}</option>
        {niches.map((n) => (
          <option key={n.id} value={n.id}>
            {n.name}
          </option>
        ))}
      </SelectField>
      <SelectField
        label={m.dashboard.filters.region}
        className="w-full sm:w-56"
        value={f.region ?? ''}
        onChange={(e) => set({ region: e.target.value ? Number(e.target.value) : null })}
      >
        <option value="">{m.dashboard.filters.allRegions}</option>
        {regions.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label}
          </option>
        ))}
      </SelectField>
      <label className="flex min-h-11 items-center gap-2 text-body">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={f.includeSnoozed}
          onChange={(e) => set({ includeSnoozed: e.target.checked })}
        />
        {m.dashboard.filters.includeSnoozed}
      </label>
      <p role="status" className="text-label text-text-muted">
        {pending ? m.dashboard.filters.updating : ''}
      </p>
    </div>
  );
}
