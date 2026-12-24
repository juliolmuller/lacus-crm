import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';

import { getMessages } from '@/lib/i18n/server';
import { type Alert } from '@/lib/services/dashboard';

/**
 * Queue and budget alerts. Google and sync already show up in the shell.
 */
export async function DashboardAlerts({
  alerts,
}: {
  alerts: Alert[];
}): Promise<null | React.JSX.Element> {
  const m = await getMessages();
  const own = alerts.filter((a) => a.kind === 'queue_errors' || a.kind === 'over_budget');

  if (!own.length) return null;

  return (
    <ul className="flex flex-col gap-2" aria-label={m.dashboard.alerts.label}>
      {own.map((a) => (
        <li
          key={a.kind}
          role="alert"
          data-testid={`alert-${a.kind}`}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-danger/40 bg-danger/10 p-3 text-body"
        >
          <AlertTriangle className="size-4 shrink-0 text-danger-text" aria-hidden />
          <span className="min-w-0 flex-1">
            {a.kind === 'over_budget'
              ? m.dashboard.alerts.overBudget(a.requestsToday, a.budget)
              : m.dashboard.alerts.queueErrors(a.count)}
          </span>
          <Link href={a.href} className="text-primary underline-offset-4 hover:underline">
            {m.dashboard.alerts.seeQueue}
          </Link>
        </li>
      ))}
    </ul>
  );
}
