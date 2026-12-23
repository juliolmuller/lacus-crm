'use client';

import { useState } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth/client';

export function ConsentForm({ scope }: { scope: string }): React.JSX.Element {
  const m = useMessages();
  const [busy, setBusy] = useState<'allow' | 'deny' | null>(null);
  const [error, setError] = useState<null | string>(null);

  async function answer(accept: boolean): Promise<void> {
    setBusy(accept ? 'allow' : 'deny');

    const { data, error } = await authClient.oauth2.consent({
      accept,
      scope: accept ? scope : undefined,
    });

    if (error || !data?.url) {
      setBusy(null);
      setError(m.consent.failed);

      return;
    }

    window.location.href = data.url; // full-screen redirect, also in the installed app
  }

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <p role="alert" className="text-body text-danger-text">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <Button
          className="flex-1"
          loading={busy === 'allow'}
          disabled={!!busy}
          onClick={() => answer(true)}
        >
          {m.consent.allow}
        </Button>
        <Button
          variant="secondary"
          className="flex-1"
          loading={busy === 'deny'}
          disabled={!!busy}
          onClick={() => answer(false)}
        >
          {m.consent.deny}
        </Button>
      </div>
    </div>
  );
}
