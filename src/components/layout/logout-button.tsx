'use client';

import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth/client';

export function LogoutButton({ iconOnly }: { iconOnly?: boolean }): React.JSX.Element {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  return (
    <Button
      variant="ghost"
      size="lg"
      loading={loading}
      aria-label="Sair"
      title="Sair"
      className="w-full justify-start"
      onClick={async () => {
        setLoading(true);
        await authClient.signOut(); // revokes the session in the database
        // the service worker clears the runtime caches (snapshot with user data)
        navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_CACHES' });
        router.replace('/login');
      }}
    >
      {!loading && <LogOut className="size-4" aria-hidden />}
      {!iconOnly && 'Sair'}
    </Button>
  );
}
