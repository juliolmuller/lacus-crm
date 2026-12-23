'use client';

import { useQueryState } from 'nuqs';
import { useTransition } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { boardSearchParams } from '@/lib/funnel/board-filters';
import { cn } from '@/lib/utils';

/**
 * "Mostrar adiadas" switch: the state lives in the URL (`?snoozed=true`) and
 * the server reloads the board when it changes.
 */
export function SnoozedToggle(): React.JSX.Element {
  const m = useMessages();
  const [pending, start] = useTransition();
  const [on, setOn] = useQueryState(
    'snoozed',
    boardSearchParams.snoozed.withOptions({
      shallow: false,
      history: 'replace',
      startTransition: start,
    }),
  );

  return (
    <div aria-busy={pending}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => setOn(!on)}
        className="flex min-h-11 items-center gap-2 rounded-md px-2 text-body outline-offset-2 focus-visible:outline-2 focus-visible:outline-focus-ring"
      >
        <span
          aria-hidden
          className={cn(
            'flex h-5 w-9 shrink-0 items-center rounded-full border border-border-strong px-0.5',
            on ? 'justify-end bg-primary' : 'justify-start bg-surface-3',
          )}
        >
          <span
            className={cn(
              'size-3.5 rounded-full motion-safe:transition-transform',
              on ? 'bg-primary-fg' : 'bg-text-muted',
            )}
          />
        </span>
        {m.funnel.board.showSnoozed}
      </button>
    </div>
  );
}
