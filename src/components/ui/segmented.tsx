'use client';

import { type KeyboardEvent, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

const STEP: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * One choice among a few, all visible (theme, density, language). A WAI-ARIA
 * radio group: one Tab stop, and the arrows (with wrap), Home and End move the
 * focus and choose.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  busy,
}: {
  busy?: boolean;
  label: string;
  onChange: (value: T) => void;
  options: ReadonlyArray<{ content: ReactNode; lang?: string; value: T }>;
  value: T;
}): React.JSX.Element {
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return; // browser shortcuts, like Alt+Left

    const last = options.length - 1;
    const step = STEP[e.key];
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? last
          : step && (index + step + options.length) % options.length;

    if (next === undefined) return;

    e.preventDefault();

    if (busy) return; // the choice would be ignored, and the focus would leave it

    e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus();
    onChange(options[next]!.value);
  };

  // an unknown value leaves the group reachable through its first option
  const tabStop = options.some((o) => o.value === value) ? value : options[0]?.value;

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-busy={busy}
      className="inline-flex rounded-md border border-border-strong bg-surface-3 p-0.5"
    >
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          lang={o.lang}
          aria-checked={value === o.value}
          tabIndex={tabStop === o.value ? 0 : -1}
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => onKeyDown(e, i)}
          className={cn(
            'flex min-h-11 items-center gap-1.5 rounded-sm px-2.5 text-label transition-colors duration-(--duration-fast)',
            value === o.value ? 'bg-primary text-primary-fg' : 'text-text-muted hover:text-text',
          )}
        >
          {o.content}
        </button>
      ))}
    </div>
  );
}
