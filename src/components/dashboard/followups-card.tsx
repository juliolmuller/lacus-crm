import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';

import { ReminderItem } from '@/components/reminders/reminder-item';
import { type FollowupItem } from '@/lib/dashboard/followup-items';
import { getFormat, getMessages } from '@/lib/i18n/server';

import { Empty, Panel } from './panel';
import { ResumeDealItem } from './resume-deal-item';

export interface Band {
  /**
   * Reminders plus resume items.
   */
  count: number;
  id: string;
  items: FollowupItem[];
  /**
   * Reminders in the band; `/calendar` lists only these.
   */
  reminderCount: number;
  tab: string;
  title: string;
}

/**
 * Overdue (red, with icon), today and next 7 days. Reminders keep the
 * `/calendar` actions; postponed deals about to resume show as computed items.
 * The "Ver os N" link counts reminders only, as `/calendar` does not list
 * resume items; resume items cut by the preview limit get their own link to the
 * funnel board with the postponed deals shown.
 */
export async function FollowupsCard({
  bands,
  today,
}: {
  bands: Band[];
  today: string;
}): Promise<React.JSX.Element> {
  const [m, format] = await Promise.all([getMessages(), getFormat()]);
  const total = bands.reduce((s, b) => s + b.count, 0);

  return (
    <Panel
      title={m.dashboard.followups.title}
      action={
        <Link
          href="/calendar"
          className="text-body text-primary underline-offset-4 hover:underline"
        >
          {m.dashboard.followups.seeAll}
        </Link>
      }
    >
      {total === 0 ? (
        <Empty>{m.dashboard.followups.none}</Empty>
      ) : (
        bands.map((b) => {
          const shownReminders = b.items.filter((it) => it.kind === 'reminder').length;
          const hiddenResumes = b.count - b.reminderCount - (b.items.length - shownReminders);

          return (
            <div key={b.id} className="flex flex-col gap-2" data-testid={`followups-${b.id}`}>
              <h3
                className={
                  b.id === 'overdue' && b.count > 0
                    ? 'flex items-center gap-1.5 text-label font-semibold text-danger-text'
                    : 'text-label font-semibold text-text-muted'
                }
              >
                {b.id === 'overdue' && b.count > 0 && (
                  <AlertTriangle className="size-4" aria-hidden />
                )}
                {b.title} <span className="tabular">({format.number(b.count)})</span>
              </h3>
              {b.items.length ? (
                <ul className="flex flex-col gap-2">
                  {b.items.map((it) =>
                    it.kind === 'reminder' ? (
                      <ReminderItem key={`r-${it.reminder.id}`} r={it.reminder} />
                    ) : (
                      <ResumeDealItem key={`d-${it.deal.dealId}`} d={it.deal} today={today} />
                    ),
                  )}
                </ul>
              ) : (
                <Empty>{m.dashboard.followups.bandEmpty}</Empty>
              )}
              {b.reminderCount > shownReminders && (
                <Link
                  href={`/calendar?tab=${b.tab}`}
                  className="text-label text-primary underline-offset-4 hover:underline"
                >
                  {m.dashboard.followups.seeBand(b.reminderCount)}
                </Link>
              )}
              {hiddenResumes > 0 && (
                <Link
                  href="/funnel?snoozed=true"
                  className="text-label text-primary underline-offset-4 hover:underline"
                >
                  {m.dashboard.followups.seeResumes(hiddenResumes)}
                </Link>
              )}
            </div>
          );
        })
      )}
    </Panel>
  );
}
