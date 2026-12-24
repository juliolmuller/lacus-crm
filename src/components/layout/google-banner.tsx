import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';

import { getDb } from '@/lib/db';
import { getMessages } from '@/lib/i18n/server';
import { syncOverview } from '@/lib/services/calendar-sync';

/**
 * Shell notice: Google needs to reconnect (invalid_grant) or some reminders did
 * not sync.
 */
export async function GoogleBanner(): Promise<null | React.JSX.Element> {
  const m = await getMessages();
  const o = await syncOverview(getDb());
  const reauth = o.status === 'needs_reauth';

  if (!reauth && !(o.status === 'active' && o.errors > 0)) return null;

  return (
    <div
      role="status"
      data-testid="google-banner"
      className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-warning/40 bg-warning/10 p-3 text-body"
    >
      <AlertTriangle className="size-4 shrink-0 text-warning-text" aria-hidden />
      <span className="min-w-0 flex-1">
        {reauth ? m.nav.google.needsReauth : m.nav.google.unsynced(o.errors)}
      </span>
      {reauth ? (
        <a href="/api/google/connect" className="text-primary underline-offset-4 hover:underline">
          {m.nav.google.reconnect}
        </a>
      ) : (
        <Link href="/settings#google" className="text-primary underline-offset-4 hover:underline">
          {m.nav.google.details}
        </Link>
      )}
    </div>
  );
}
