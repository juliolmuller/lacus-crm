'use client';

import { Toaster as Sonner } from 'sonner';

import { useMessages } from '@/components/i18n/i18n-provider';

// 5 s lifetime (8 s with an action, via `duration` on the toast); sonner already uses aria-live="polite".
export function Toaster(): React.JSX.Element {
  const m = useMessages();

  return (
    <Sonner
      containerAriaLabel={m.common.notifications}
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
