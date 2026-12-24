import { getFormat, getMessages } from '@/lib/i18n/server';
import { cn } from '@/lib/utils';

interface Day {
  at: string;
  day: string;
  leadsSaved: number;
  requests: number;
}

/**
 * API usage today × budget and the records of the last 30 days (summed by dia).
 */
export async function UsagePanel({
  today,
  days,
}: {
  days: Day[];
  today: { budget: number; remaining: number; requestsToday: number };
}): Promise<React.JSX.Element> {
  const [m, format] = await Promise.all([getMessages(), getFormat()]);
  const t = m.automation.usage;
  const over = today.requestsToday > today.budget;
  const byDay = new Map<string, { leads: number; requests: number }>();
  for (const d of days) {
    const c = byDay.get(d.day) ?? { requests: 0, leads: 0 };

    byDay.set(d.day, { requests: c.requests + d.requests, leads: c.leads + d.leadsSaved });
  }

  return (
    <aside
      aria-label={t.title}
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface-1 p-4"
    >
      <h2 className="text-section">{t.title}</h2>
      <p className="tabular text-body">
        <span className={cn('text-section', over && 'text-danger-text')}>
          {format.number(today.requestsToday)}
        </span>{' '}
        {t.today(today.budget, today.remaining)}
      </p>
      <div
        role="progressbar"
        aria-label={t.progress}
        aria-valuemin={0}
        aria-valuemax={today.budget}
        aria-valuenow={Math.min(today.requestsToday, today.budget)}
        className="h-2 overflow-hidden rounded-full bg-surface-3"
      >
        <div
          className={cn('h-full rounded-full', over ? 'bg-danger' : 'bg-primary')}
          style={{
            width: `${Math.min(100, (today.requestsToday / Math.max(1, today.budget)) * 100)}%`,
          }}
        />
      </div>
      <table className="w-full text-left text-label">
        <caption className="mb-1 text-left text-text-muted">{t.last30}</caption>
        <thead className="text-text-muted">
          <tr>
            <th className="py-1">{t.day}</th>
            <th className="py-1 text-right">{t.requests}</th>
            <th className="py-1 text-right">{t.leads}</th>
          </tr>
        </thead>
        <tbody>
          {[...byDay].map(([day, v]) => (
            <tr key={day} className="border-t border-border tabular">
              <td className="py-1">{format.dayMonth(day)}</td>
              <td className="py-1 text-right">{format.number(v.requests)}</td>
              <td className="py-1 text-right">{format.number(v.leads)}</td>
            </tr>
          ))}
          {!byDay.size && (
            <tr>
              <td colSpan={3} className="py-2 text-text-muted">
                {t.empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </aside>
  );
}
