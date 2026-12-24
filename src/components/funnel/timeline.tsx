'use client';

import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { BackdatedBadge } from '@/components/ui/backdated-badge';
import { type interactions } from '@/lib/db/schema';
import { type TimelineItem } from '@/lib/services/deals';

type Interaction = typeof interactions.$inferSelect;

const box = 'flex flex-col gap-0.5 rounded-md border border-border bg-surface-2 p-3';

export function InteractionItem({ i }: { i: Interaction }): React.JSX.Element {
  const m = useMessages();
  const format = useFormat();

  return (
    <li className={box}>
      <div className="flex justify-between gap-2 text-label text-text-muted">
        <span>
          {m.labels.interaction[i.type]} · {m.labels.direction[i.direction]}
          {i.outcome ? ` · ${m.labels.outcome[i.outcome]}` : ''}
          {i.createdBy === 'import' ? ` · ${m.funnel.timeline.imported}` : ''}
        </span>
        <span className="flex flex-wrap items-center justify-end gap-2">
          {i.recordedAt && <BackdatedBadge recordedAt={i.recordedAt} />}
          <time dateTime={i.occurredAt.toISOString()}>{format.dateTime(i.occurredAt)}</time>
        </span>
      </div>
      <p className="text-body">{i.summary}</p>
      {i.body && <p className="text-body whitespace-pre-line text-text-muted">{i.body}</p>}
    </li>
  );
}

/**
 * Unified deal timeline: interactions, stage changes and reminders.
 */
export function DealTimeline({ items }: { items: TimelineItem[] }): React.JSX.Element {
  const m = useMessages();
  const format = useFormat();

  if (!items.length) return <p className="text-body text-text-muted">{m.funnel.timeline.empty}</p>;

  return (
    <ol className="flex flex-col gap-3">
      {items.map((it) =>
        it.kind === 'interaction' ? (
          <InteractionItem key={it.id} i={it.row} />
        ) : (
          <li key={it.id} className={box}>
            <div className="flex justify-between gap-2 text-label text-text-muted">
              <span>
                {it.kind === 'stage' ? m.funnel.timeline.stage : m.funnel.timeline.reminder}
              </span>
              <span className="flex flex-wrap items-center justify-end gap-2">
                {it.kind === 'reminder' && it.row.status === 'done' && it.row.recordedAt && (
                  <BackdatedBadge recordedAt={it.row.recordedAt} />
                )}
                <time dateTime={it.at.toISOString()}>{format.dateTime(it.at)}</time>
              </span>
            </div>
            <p className="text-body">
              {it.kind === 'stage'
                ? it.from
                  ? m.funnel.timeline.moved(it.from, it.to, m.labels.source[it.source])
                  : m.funnel.timeline.created(it.to, m.labels.source[it.source])
                : `${it.row.title} (${m.funnel.timeline.reminderState[it.row.status]})`}
            </p>
          </li>
        ),
      )}
    </ol>
  );
}
