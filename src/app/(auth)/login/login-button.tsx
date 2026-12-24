'use client';

import { useState } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth/client';

export function LoginButton({ disabled }: { disabled?: boolean }): React.JSX.Element {
  const m = useMessages();
  const [loading, setLoading] = useState(false);

  return (
    <Button
      size="lg"
      className="w-full"
      loading={loading}
      disabled={disabled}
      onClick={async () => {
        setLoading(true);

        // full-screen redirect (never a popup), also in the installed app
        const { error } = await authClient.signIn.social({
          provider: 'vercel',
          callbackURL: '/',
          errorCallbackURL: '/login',
        });

        if (error) setLoading(false);
      }}
    >
      {m.auth.signIn}
    </Button>
  );
}
