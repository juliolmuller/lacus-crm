'use client';

import { Download, Share } from 'lucide-react';
import { useEffect, useState } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';

type InstallEvent = Event & { prompt(): Promise<void> };

const isIos = (): boolean => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = (): boolean =>
  matchMedia('(display-mode: standalone)').matches
  || (navigator as { standalone?: boolean } & Navigator).standalone === true;

/**
 * Instructions for iOS (Safari has no `beforeinstallprompt`).
 */
export function IosSteps(): React.JSX.Element {
  const m = useMessages();

  return (
    <ol className="list-decimal space-y-1 pl-5 text-body">
      <li>{m.pwa.iosShare(<Share className="inline size-4" aria-hidden />)}</li>
      <li>{m.pwa.iosAdd}</li>
      <li>{m.pwa.iosConfirm}</li>
    </ol>
  );
}

/**
 * "Mais": "Instalar app" button (Chrome/Android) or the instructions (iOS).
 * Goes away once the app is installed.
 */
export function InstallApp(): null | React.JSX.Element {
  const m = useMessages();
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [mode, setMode] = useState<'installed' | 'ios' | 'other'>('other');

  useEffect(() => {
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- client-only detection
    setMode(isStandalone() ? 'installed' : isIos() ? 'ios' : 'other');

    const onPrompt = (e: Event): void => {
      e.preventDefault();
      setPrompt(e as InstallEvent);
    };
    const onInstalled = (): void => setMode('installed');

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);

    return (): void => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (mode === 'installed') return null;

  if (mode === 'ios')
    return (
      <div className="flex flex-col gap-2">
        <h2 className="text-label text-text-muted">{m.pwa.install}</h2>
        <IosSteps />
      </div>
    );

  if (!prompt) return null;

  return (
    <Button
      variant="secondary"
      size="lg"
      className="w-full justify-start"
      onClick={async () => {
        await prompt.prompt();
        setPrompt(null);
      }}
    >
      <Download className="size-4" aria-hidden /> {m.pwa.install}
    </Button>
  );
}
