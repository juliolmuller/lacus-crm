'use client';

import { Rows2, Rows3 } from 'lucide-react';
import { useEffect, useState } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Segmented } from '@/components/ui/segmented';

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
    <Segmented
      label={m.common.density.label}
      value={density}
      options={options.map(({ value, Icon }) => ({
        value,
        content: (
          <>
            <Icon className="size-4" aria-hidden />
            {m.common.density[value]}
          </>
        ),
      }))}
      onChange={choose}
    />
  );
}
