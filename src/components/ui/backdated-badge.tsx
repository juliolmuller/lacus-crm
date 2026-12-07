'use client';

import { History } from 'lucide-react';
import { useId, useRef, useState } from 'react';

import { formatWhen } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Read-only marker for a history entry recorded later than it happened. A
 * focusable badge (icon + text, never color alone) with a tooltip that shows
 * the real recording time. The tooltip opens on hover, on keyboard focus and on
 * tap, stays open while hovered or focused, and closes with Escape and on blur
 * (WCAG 1.4.13). While closed it stays in the accessibility tree through
 * `aria-describedby`. The touch area is extended to 44 px by the
 * pseudo-element.
 */
export function BackdatedBadge({ recordedAt }: { recordedAt: Date | string }): React.JSX.Element {
  const tipId = useId();
  const [open, setOpen] = useState(false);
  const pointerRef = useRef('');

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-describedby={tipId}
        aria-expanded={open}
        className="relative inline-flex items-center gap-1 rounded-full border border-border bg-surface-3 px-2 py-0.5 text-label text-text-muted outline-offset-2 before:absolute before:inset-x-0 before:-inset-y-3 before:content-[''] focus-visible:outline-2 focus-visible:outline-primary"
        onPointerDown={(e) => {
          pointerRef.current = e.pointerType;
        }}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') setOpen(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setOpen(false);
        }}
        // a tap focuses the button on some browsers and then clicks it: only keyboard focus opens
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        // a mouse already opens it by hovering: only touch, pen and keyboard toggle on click
        onClick={() => {
          if (pointerRef.current !== 'mouse') setOpen((v) => !v);

          pointerRef.current = '';
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      >
        <History className="size-3" aria-hidden />
        Data retroativa
      </button>
      <span
        role="tooltip"
        id={tipId}
        data-state={open ? 'open' : 'closed'}
        className={cn(
          open
            && 'absolute top-full right-0 z-30 mt-2 w-max max-w-[min(16rem,80vw)] rounded-md border border-border bg-surface-3 px-2 py-1 text-label text-text shadow-md motion-safe:transition-opacity',
          !open && 'sr-only',
        )}
      >
        Registrado em {formatWhen(new Date(recordedAt))}
      </span>
    </span>
  );
}
