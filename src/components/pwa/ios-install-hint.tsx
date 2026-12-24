'use client';

import { useEffect, useState } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { IosSteps } from '@/components/pwa/install-app';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';

const KEY = 'ios-install-hint';

/**
 * Shows once, in iOS Safari, how to install (SPEC 8). `navigator.standalone`
 * false = still in the browser.
 */
export function IosInstallHint(): React.JSX.Element {
  const m = useMessages();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = (navigator as { standalone?: boolean } & Navigator).standalone;

    try {
      if (ios && standalone === false && !localStorage.getItem(KEY)) {
        // eslint-disable-next-line @eslint-react/set-state-in-effect -- client-only detection
        setOpen(true);
        localStorage.setItem(KEY, '1');
      }
    } catch {
      // localStorage unavailable (private browsing or blocked): goes on with the default
    }
  }, []);

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title={m.pwa.iosTitle}
      description={m.pwa.iosDescription}
    >
      <div className="flex flex-col gap-4">
        <IosSteps />
        <Button onClick={() => setOpen(false)}>{m.pwa.gotIt}</Button>
      </div>
    </Dialog>
  );
}
