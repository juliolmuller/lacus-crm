import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';

import { getFormat, getMessages } from '@/lib/i18n/server';
import { type Prospecting } from '@/lib/services/dashboard';
import { cn } from '@/lib/utils';

import { Sparkline } from './charts';
import { Panel } from './panel';

/**
 * API usage today × budget (exceeded: red, icon and text), 14 days and the
 * queue.
 */
export async function ProspectingCard({ p }: { p: Prospecting }): Promise<React.JSX.Element> {
  const m = await getMessages();
  const format = await getFormat();
  const pct = Math.min(100, (p.requestsToday / p.budget) * 100);

  return (
    <Panel
      title={m.dashboard.prospecting.title}
      action={
        <Link
          href="/automation"
          className="text-body text-primary underline-offset-4 hover:underline"
        >
          {m.dashboard.prospecting.openQueue}
        </Link>
      }
    >
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="tabular text-body">
            {m.dashboard.prospecting.requestsToday(
              <span className={cn('text-section', p.overBudget && 'text-danger-text')}>
                {format.number(p.requestsToday)}
              </span>,
              p.budget,
            )}
          </p>
          {p.overBudget && (
            <span className="flex items-center gap-1 text-label font-semibold text-danger-text">
              <AlertTriangle className="size-4" aria-hidden />
              {m.dashboard.prospecting.overBudget}
            </span>
          )}
        </div>
        <div
          role="progressbar"
          aria-label={m.dashboard.prospecting.progress}
          aria-valuemin={0}
          aria-valuemax={p.budget}
          aria-valuenow={Math.min(p.requestsToday, p.budget)}
          aria-valuetext={m.dashboard.prospecting.progressValue(p.requestsToday, p.budget)}
          className="h-2 overflow-hidden rounded-full bg-surface-3"
        >
          <div
            className={cn('h-full rounded-full', p.overBudget ? 'bg-danger' : 'bg-primary')}
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="tabular text-label text-text-muted">
          {m.dashboard.prospecting.savedToday(p.savedToday)}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <Sparkline
          data={p.series.map((d) => ({ name: format.dayMonth(d.day), requests: d.requests }))}
          budget={p.budget}
          label={m.dashboard.prospecting.chart}
        />
        <p className="text-label text-text-muted">{m.dashboard.prospecting.chartNote}</p>
      </div>

      <dl className="grid grid-cols-4 gap-2 text-center">
        {(['pending', 'done', 'error', 'skipped'] as const).map((status) => (
          <div key={status} className="rounded-md bg-surface-2 px-1 py-2">
            <dd
              className={cn(
                'tabular text-lead font-semibold',
                status === 'error' && p.queue.error > 0 && 'text-danger-text',
              )}
            >
              {format.number(p.queue[status])}
            </dd>
            <dt className="text-label text-text-muted">{m.dashboard.prospecting.queue[status]}</dt>
          </div>
        ))}
      </dl>
      <p className="text-body">
        <span className="text-text-muted">{m.dashboard.prospecting.next}</span>
        {p.next
          ? m.dashboard.prospecting.nextItem(p.next.niche, p.next.region)
          : m.dashboard.prospecting.queueEmpty}
      </p>
    </Panel>
  );
}
