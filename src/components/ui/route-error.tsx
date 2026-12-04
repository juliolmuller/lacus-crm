'use client';

import { AlertTriangle } from 'lucide-react';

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
  return (
    <EmptyState
      icon={AlertTriangle}
      title={`Não foi possível carregar ${what}`}
      action={<Button onClick={reset}>Tentar novamente</Button>}
    >
      Verifique a conexão com o banco e tente novamente.
    </EmptyState>
  );
}
