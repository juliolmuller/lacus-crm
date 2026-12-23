'use client';

import { useEffect, useState } from 'react';

import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { Badge } from '@/components/ui/badge';
import { type OfflineSnapshot } from '@/lib/services/offline';

export function OfflineView(): React.JSX.Element {
  const m = useMessages();
  const t = m.pwa.offline;
  const format = useFormat();
  const [snap, setSnap] = useState<null | OfflineSnapshot | undefined>(undefined);

  useEffect(() => {
    const ctrl = new AbortController();

    // the service worker answers with the last stored snapshot when the network fails
    fetch('/api/offline/snapshot', { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<OfflineSnapshot>) : null))
      .then(setSnap, () => setSnap(null));

    return (): void => ctrl.abort();
  }, []);

  if (snap === undefined) return <p role="status">{t.loading}</p>;

  if (snap === null)
    return (
      <section className="flex flex-col gap-2">
        <h1 className="text-page">{t.title}</h1>
        <p className="text-body text-text-muted">{t.empty}</p>
      </section>
    );

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-page">{t.title}</h1>
        <p role="status" className="text-body text-text-muted">
          {t.dataFrom(format.dateTimeShort(new Date(snap.generatedAt)))}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="text-section">{t.reminders}</h2>
        {snap.reminders.length === 0 ? (
          <p className="text-body text-text-muted">{t.noReminders}</p>
        ) : (
          <ul className="overflow-hidden rounded-lg border border-border bg-surface-1">
            {snap.reminders.map((r) => (
              <li
                key={r.id}
                className="flex flex-col gap-1 border-b border-border p-3 last:border-0"
              >
                <span className="text-body font-medium">{r.title}</span>
                <span className="flex flex-wrap items-center gap-2 text-body text-text-muted">
                  {r.leadName} · {format.dateTimeShort(new Date(r.dueAt))}
                  {r.overdue && <Badge tone="danger">{t.overdue}</Badge>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="text-section">{t.leads}</h2>
        <ul className="overflow-hidden rounded-lg border border-border bg-surface-1">
          {snap.leads.map((l) => (
            <li key={l.id} className="flex flex-col gap-1 border-b border-border p-3 last:border-0">
              <span className="flex items-center justify-between gap-2">
                <span className="text-body font-medium">{l.name}</span>
                <span className="text-label text-text-muted">{t.score(l.score)}</span>
              </span>
              <span className="text-body text-text-muted">
                {m.labels.status[l.status]}
                {l.nextAction ? ` · ${l.nextAction}` : ''}
              </span>
              {l.phone && (
                <a
                  href={`tel:${l.phone}`}
                  className="text-body text-primary underline-offset-4 hover:underline"
                >
                  {l.phone}
                </a>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
