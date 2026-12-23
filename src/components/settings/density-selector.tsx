'use client';

import { Rows2, Rows3 } from 'lucide-react';
import { useEffect, useState } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { cn } from '@/lib/utils';

type Density = 'comfortable' | 'compact';
const options = [
  { value: 'comfortable', Icon: Rows2 },
  { value: 'compact', Icon: Rows3 },
] as const;

function saveDensity(d: Density): void {
  document.documentElement.dataset.density = d;

  try {
    localStorage.setItem('density', d);
  } catch {
    // localStorage unavailable (private browsing or blocked): goes on with the default
  }
}

/**
 * Table density. The effective value lives in `<html data-density>` (the layout
 * script applies the default: comfortable on mobile, compact on desktop).
 */
export function DensitySelector(): React.JSX.Element {
  const m = useMessages();
  const [density, setDensity] = useState<Density>('comfortable');

  useEffect(() => {
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- reads the effective value on the client only
    setDensity((document.documentElement.dataset.density as Density) || 'comfortable');
  }, []);

  const choose = (d: Density): void => {
    setDensity(d);
    saveDensity(d);
  };

  return (
    <div
      role="radiogroup"
      aria-label={m.common.density.label}
      className="inline-flex rounded-md border border-border-strong bg-surface-3 p-0.5"
    >
      {options.map(({ value, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={density === value}
          onClick={() => choose(value)}
          className={cn(
            'flex min-h-9 items-center gap-1.5 rounded-sm px-2.5 text-label transition-colors duration-(--duration-fast)',
            density === value ? 'bg-primary text-primary-fg' : 'text-text-muted hover:text-text',
          )}
        >
          <Icon className="size-4" aria-hidden />
          {m.common.density[value]}
        </button>
      ))}
    </div>
  );
}
