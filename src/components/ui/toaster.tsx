'use client';

import { Toaster as Sonner } from 'sonner';

// 5 s lifetime (8 s with an action, via `duration` on the toast); sonner already uses aria-live="polite".
export function Toaster(): React.JSX.Element {
  return (
    <Sonner
      duration={5000}
      style={
        {
          '--normal-bg': 'var(--surface-2)',
          '--normal-text': 'var(--text)',
          '--normal-border': 'var(--border-strong)',
          'zIndex': 60,
        } as React.CSSProperties
      }
    />
  );
}
