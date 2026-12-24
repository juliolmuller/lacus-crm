import { BellOff } from 'lucide-react';
import { type Metadata } from 'next';
import Link from 'next/link';

import { ReminderItem } from '@/components/reminders/reminder-item';
import { rowToView } from '@/components/reminders/view';
import { EmptyState } from '@/components/ui/empty-state';
import { getDb } from '@/lib/db';
import { getFormat, getMessages } from '@/lib/i18n/server';
import { listReminders, type ReminderTab, whatsappLinks } from '@/lib/services/reminders';
import { cn } from '@/lib/utils';

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages();

  return { title: m.calendar.title };
}

const tabs = ['overdue', 'today', 'upcoming', 'done'] as const satisfies ReminderTab[];

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}): Promise<React.JSX.Element> {
  const [m, format] = await Promise.all([getMessages(), getFormat()]);
  const { tab: raw } = await searchParams;
  const tab = tabs.find((t) => t === raw) ?? 'today';
  const db = getDb();
  const now = new Date();
  const { rows, counts } = await listReminders(db, tab, now);
  const links = await whatsappLinks(db, rows, now);

  return (
    <section className="flex max-w-4xl flex-col gap-4">
      <h1 className="text-page">{m.calendar.title}</h1>
      <nav
        aria-label={m.calendar.filter}
        className="flex gap-1 overflow-x-auto border-b border-border pb-px"
      >
        {tabs.map((t) => (
          <Link
            key={t}
            href={`/calendar?tab=${t}`}
            aria-current={t === tab ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-body whitespace-nowrap',
              t === tab
                ? 'border-primary text-text'
                : 'border-transparent text-text-muted hover:text-text',
            )}
          >
            {m.calendar.tabs[t]}
            {(t === 'overdue' || t === 'today') && counts[t] > 0 && (
              <span className="tabular ml-1.5 rounded-full bg-surface-3 px-1.5 text-label">
                {format.number(counts[t])}
              </span>
            )}
          </Link>
        ))}
      </nav>
      {rows.length ? (
        <ul className="flex flex-col gap-2" aria-label={m.calendar.tabs[tab]}>
          {rows.map((r) => (
            <ReminderItem key={r.id} r={rowToView(r, now, links.get(r.id) ?? null)} />
          ))}
        </ul>
      ) : (
        <EmptyState icon={BellOff} title={m.calendar.empty[tab]}>
          {m.calendar.emptyHint}
        </EmptyState>
      )}
    </section>
  );
}
