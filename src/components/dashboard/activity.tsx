'use client';

import { ArrowRightLeft, Bot, MessageSquare } from 'lucide-react';
import Link from 'next/link';

import { useMessages } from '@/components/i18n/i18n-provider';
import { type ActivityItem } from '@/lib/services/dashboard';

import { Timeline, type TimelineEntry } from './timeline';

const leadLink = (a: ActivityItem): React.JSX.Element => (
  <Link
    href={`/leads?lead=${a.leadId}`}
    className="text-primary underline-offset-4 hover:underline"
  >
    {a.leadName}
  </Link>
);

/**
 * Latest interactions, deal moves and leads from the automatic prospecting.
 */
export function ActivityTimeline({ items }: { items: ActivityItem[] }): React.JSX.Element {
  const m = useMessages();
  const entries: TimelineEntry[] = items.map((a, i) => {
    const id = `${a.kind}-${a.leadId}-${a.at.getTime()}-${i}`;

    if (a.kind === 'interaction')
      return {
        id,
        Icon: MessageSquare,
        title: (
          <>
            {m.labels.interaction[a.type as keyof typeof m.labels.interaction]} · {leadLink(a)}
          </>
        ),
        detail: `${m.labels.direction[a.direction as keyof typeof m.labels.direction]}: ${a.summary}`,
        at: a.at,
      };

    if (a.kind === 'move') {
      const source = m.labels.source[a.source as keyof typeof m.labels.source];

      return {
        id,
        Icon: ArrowRightLeft,
        title: <>{leadLink(a)}</>,
        detail: a.from
          ? m.dashboard.activity.moved(a.from, a.to, source)
          : m.dashboard.activity.entered(a.to, source),
        at: a.at,
      };
    }

    return { id, Icon: Bot, title: m.dashboard.activity.autoLead(leadLink(a)), at: a.at };
  });

  return <Timeline items={entries} label={m.dashboard.activity.title} />;
}
