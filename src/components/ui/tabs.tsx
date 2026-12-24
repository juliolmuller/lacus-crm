'use client';

import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';

import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { cn } from '@/lib/utils';

interface TabItem {
  /**
   * Classes for the panel element.
   */
  className?: string;
  id: string;
  label: string;
  panel: ReactNode;
}

/**
 * Tabs (WAI-ARIA): arrows and Home/End; the panels arrive ready from the
 * server.
 *
 * Split mode (`columnsFrom="md"`): from that breakpoint up, every panel is
 * shown at once (the caller lays them out through `className`) and the tablist
 * disappears, both visually and from the accessibility tree; below it, it is a
 * regular tab set. Each panel is rendered once. Inactive panels are hidden with
 * `max-md:hidden` rather than the `hidden` attribute because Tailwind's
 * preflight forces `[hidden]` to `display: none !important`, which no `md:`
 * class can override.
 */
export function Tabs({
  label,
  tabs,
  columnsFrom,
  className,
}: {
  className?: string;
  columnsFrom?: 'md';
  /**
   * Accessible name of the tablist.
   */
  label: string;
  tabs: TabItem[];
}): React.JSX.Element {
  const baseId = useId();
  const [active, setActive] = useState(tabs[0]!.id);
  // `48rem` is Tailwind's `md`; keep it in rem so JS and the `md:` classes flip together
  const wide = useMediaQuery('(min-width: 48rem)');
  const split = columnsFrom !== undefined;
  const plain = split && wide;
  const onKey = (e: KeyboardEvent): void => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return; // browser shortcuts, like Alt+Left

    const i = tabs.findIndex((t) => t.id === active);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];

    if (next === undefined) return;

    e.preventDefault();

    const t = tabs[(next + tabs.length) % tabs.length]!;

    setActive(t.id);
    document.getElementById(`${baseId}-tab-${t.id}`)?.focus();
  };

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {!plain && (
        // eslint-disable-next-line jsx-a11y-x/interactive-supports-focus -- focus lives on the tabs inside (roving arrows)
        <div
          role="tablist"
          aria-label={label}
          onKeyDown={onKey}
          className={cn(
            'flex gap-1 overflow-x-auto border-b border-border pb-px',
            split && 'md:hidden',
          )}
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              id={`${baseId}-tab-${t.id}`}
              role="tab"
              type="button"
              aria-selected={active === t.id}
              aria-controls={`${baseId}-panel-${t.id}`}
              tabIndex={active === t.id ? 0 : -1}
              onClick={() => setActive(t.id)}
              className={cn(
                '-mb-px min-h-11 border-b-2 px-3 py-2 text-body whitespace-nowrap',
                active === t.id
                  ? 'border-primary text-text'
                  : 'border-transparent text-text-muted hover:text-text',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      {tabs.map((t) => (
        <div
          key={t.id}
          {...(plain
            ? {}
            : {
                'id': `${baseId}-panel-${t.id}`,
                'role': 'tabpanel',
                'aria-labelledby': `${baseId}-tab-${t.id}`,
              })}
          hidden={split ? undefined : active !== t.id}
          className={cn(t.className, split && active !== t.id && 'max-md:hidden')}
        >
          {t.panel}
        </div>
      ))}
    </div>
  );
}
