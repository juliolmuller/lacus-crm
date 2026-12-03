'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useTransition } from 'react';

import { bindRefreshSignals, createRefreshGate, type RefreshGate } from '@/lib/refresh-on-focus';

/**
 * Atualiza os dados do Server Component (`router.refresh()`) quando a aba volta
 * ao foco ou fica visível, no máximo uma vez a cada `minIntervalMs` e nunca
 * duas ao mesmo tempo. Com `busy` (arrasto, diálogo, formulário aberto) espera
 * e roda uma vez quando liberar. Offline ou com erro, fica em silêncio. Outras
 * telas podem adotá-lo.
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
