'use client';

import { AlertTriangle } from 'lucide-react';

import { useMessages } from '@/components/i18n/i18n-provider';

import { Button } from './button';
import { EmptyState } from './empty-state';

/**
 * Route error state (`error.tsx`): short message and "Tentar novamente".
 */
export function RouteError({
  what,
  reset,
}: {
  reset: () => void;
  what: string;
}): React.JSX.Element {
  const m = useMessages();

  return (
    <EmptyState
      icon={AlertTriangle}
      title={m.common.loadFailed(what)}
      action={<Button onClick={reset}>{m.common.tryAgain}</Button>}
    >
      {m.common.loadFailedHint}
    </EmptyState>
  );
}
