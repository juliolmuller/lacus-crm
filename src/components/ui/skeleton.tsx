'use client';

import { useMessages } from '@/components/i18n/i18n-provider';
import { cn } from '@/lib/utils';

/**
 * Pulsing block (respects prefers-reduced-motion through the global CSS).
 */
export const Skeleton = ({ className }: { className?: string }): React.JSX.Element => (
  <div aria-hidden className={cn('animate-pulse rounded-md bg-surface-3', className)} />
);

export function TableSkeleton({ rows = 8 }: { rows?: number }): React.JSX.Element {
  const m = useMessages();

  return (
    <div role="status" aria-label={m.common.loading} className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-11 w-full" />
      ))}
    </div>
  );
}
