'use client';

import { SerwistProvider, useSerwist } from '@serwist/turbopack/react';
import { type ReactNode, useEffect } from 'react';
import { toast } from 'sonner';

import { useMessages } from '@/components/i18n/i18n-provider';

/**
 * Warns when a new service worker is waiting; "Atualizar" activates and
 * reloads.
 */
function UpdateToast(): null {
  const m = useMessages();
  const { serwist } = useSerwist();

  useEffect(() => {
    if (!serwist) return;

    const show = (): number | string =>
      toast(m.pwa.updateAvailable, {
        id: 'sw-update',
        duration: Infinity,
        action: {
          label: m.pwa.update,
          onClick: () => {
            // eslint-disable-next-line @eslint-react/web-api-no-leaked-event-listener -- the page reloads as soon as it fires
            serwist.addEventListener('controlling', () => location.reload());
            serwist.messageSkipWaiting();
          },
        },
      });

    serwist.addEventListener('waiting', show);

    return (): void => serwist.removeEventListener('waiting', show);
  }, [serwist, m]);

  return null;
}

/**
 * Registers the service worker (production only). `cacheOnNavigation` is off on
 * purpose: it would store authenticated HTML. `reloadOnOnline` too, so what is
 * being typed is not lost.
 */
export function PwaProvider({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <SerwistProvider
      swUrl="/serwist/sw.js"
      disable={process.env.NODE_ENV !== 'production'}
      cacheOnNavigation={false}
      reloadOnOnline={false}
    >
      <UpdateToast />
      {children}
    </SerwistProvider>
  );
}
