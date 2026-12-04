'use client';

import { useEffect } from 'react';

/**
 * Fetches the offline snapshot with the app open; the service worker
 * (NetworkFirst) guarda a resposta.
 */
export function SnapshotWarmer(): null {
  useEffect(() => {
    const sw = navigator.serviceWorker;

    if (!sw) return;

    const warm = (): void => {
      fetch('/api/offline/snapshot').catch(() => undefined);
    };

    // only valid after the worker controls the page; before that nothing would be stored
    sw.ready.then(() =>
      sw.controller ? warm() : sw.addEventListener('controllerchange', warm, { once: true }),
    );
    window.addEventListener('online', warm);

    return (): void => {
      window.removeEventListener('online', warm);
      sw.removeEventListener('controllerchange', warm);
    };
  }, []);

  return null;
}
