'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';

import {
  disconnectGoogleAction,
  resyncGoogleAction,
  saveCalendarDefaultsAction,
} from '@/app/(app)/settings/actions';
import { useMessages } from '@/components/i18n/i18n-provider';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { textOf } from '@/lib/i18n/text-of';

interface Props {
  available: boolean;
  configured: boolean;
  email: null | string;
  errors: number;
  flash: null | string;
  lastError: null | string;
  pending: number;
  popupMinutes: number[];
  status: 'active' | 'needs_reauth' | 'revoked' | null;
}

export function GoogleSettings(p: Props): React.JSX.Element {
  const t = useMessages().settings.google;
  const router = useRouter();
  const [pending, start] = useTransition();
  const connected = p.status === 'active' || p.status === 'needs_reauth';
  const flash = p.flash ? textOf(t.flash, p.flash) : undefined;

  return (
    <div className="flex flex-col gap-4">
      {flash && (
        <p
          role="status"
          className={
            p.flash === 'connected' ? 'text-body text-success-text' : 'text-body text-danger-text'
          }
        >
          {flash}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 text-body">
        {t.status}
        {p.status === 'active' && (
          <Badge tone="success">{p.email ? t.connectedAs(p.email) : t.connected}</Badge>
        )}
        {p.status === 'needs_reauth' && <Badge tone="danger">{t.needsReauth}</Badge>}
        {!connected && <Badge>{t.disconnected}</Badge>}
        {connected && <span className="text-text-muted">{t.summary(p.pending, p.errors)}</span>}
      </div>
      {p.lastError && <p className="text-label text-danger-text">{t.lastError(p.lastError)}</p>}

      {!p.available ? (
        <p className="text-body text-text-muted">{t.productionOnly}</p>
      ) : !p.configured ? (
        <p className="text-body text-text-muted">{t.notConfigured(<code>docs/GOOGLE.md</code>)}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {/* route that redirects to Google: must be full navigation, not <Link> */}
          <a
            href="/api/google/connect"
            className={buttonVariants({
              variant: p.status === 'active' ? 'secondary' : 'primary',
              size: 'sm',
            })}
          >
            {connected ? t.reconnect : t.connect}
          </a>
          {p.status === 'active' && (
            <Button
              variant="secondary"
              size="sm"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const r = await resyncGoogleAction();

                  if (!r.ok) {
                    toast.error(r.error);

                    return;
                  }

                  toast.success(t.resynced(r.synced, r.deleted, r.errors));
                  router.refresh();
                })
              }
            >
              {t.resync}
            </Button>
          )}
          {connected && (
            <Button
              variant="ghost"
              size="sm"
              className="text-danger-text"
              loading={pending}
              onClick={() => {
                if (!window.confirm(t.confirmDisconnect)) return;

                start(async () => {
                  const r = await disconnectGoogleAction();

                  if (!r.ok) {
                    toast.error(r.error);

                    return;
                  }

                  toast.success(t.disconnectedToast);
                  router.refresh();
                });
              }}
            >
              {t.disconnect}
            </Button>
          )}
        </div>
      )}

      <form
        className="flex max-w-sm flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();

          const mins = String(new FormData(e.currentTarget).get('minutes'))
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
            .map(Number);

          if (mins.some((m) => !Number.isInteger(m) || m < 0)) {
            toast.error(t.minutesInvalid);

            return;
          }

          start(async () => {
            const r = await saveCalendarDefaultsAction(mins);

            if (!r.ok) {
              toast.error(r.error);

              return;
            }

            toast.success(t.minutesSaved);
            router.refresh();
          });
        }}
      >
        <Field
          label={t.minutes}
          name="minutes"
          defaultValue={p.popupMinutes.join(', ')}
          help={t.minutesHelp}
        />
        <div>
          <Button type="submit" size="sm" variant="secondary" loading={pending}>
            {t.saveMinutes}
          </Button>
        </div>
      </form>
    </div>
  );
}
