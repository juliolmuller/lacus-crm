'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useTransition } from 'react';

import { bindRefreshSignals, createRefreshGate, type RefreshGate } from '@/lib/refresh-on-focus';

/**
 * Refreshes the Server Component data (`router.refresh()`) when the tab comes
 * back to focus or becomes visible, at most once every `minIntervalMs` and
 * never twice at the same time. With `busy` (drag, dialog, open form) it waits
 * and runs once when released. Offline or on error, it stays silent. Other
 * screens can adopt it.
 */
export function useRefreshOnFocus({
  busy = false,
  minIntervalMs = 5000,
}: { busy?: boolean; minIntervalMs?: number } = {}): void {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const routerRef = useRef(router);
  const gateRef = useRef<null | RefreshGate>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    routerRef.current = router;
  });

  useEffect(() => {
    const gate = createRefreshGate({
      isOnline: () => navigator.onLine !== false,
      isVisible: () => document.visibilityState === 'visible',
      minIntervalMs,
      now: Date.now,
      refresh: (): void => {
        startedRef.current = true;
        startTransition(() => routerRef.current.refresh());
      },
    });

    gateRef.current = gate;

    const unbind = bindRefreshSignals(gate, window, document);

    return (): void => {
      unbind();
      gateRef.current = null;
    };
  }, [minIntervalMs]);

  useEffect(() => {
    gateRef.current?.setBusy(busy);
  }, [busy, minIntervalMs]);

  useEffect(() => {
    if (!isPending && startedRef.current) {
      startedRef.current = false;
      gateRef.current?.settle();
    }
  }, [isPending]);
}
