'use client';

import { History } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { cn } from '@/lib/utils';

/**
 * Read-only marker for a history entry recorded later than it happened. A
 * focusable badge (icon + text, never color alone) with a tooltip that shows
 * the real recording time. The tooltip opens on hover, on keyboard focus and on
 * tap; it stays open while the pointer is over the badge or the tooltip itself
 * or while the badge has keyboard focus, and Escape dismisses it (WCAG 1.4.13:
 * dismissible, hoverable, persistent). While closed it stays in the
 * accessibility tree through `aria-describedby`. The touch area is extended to
 * 44 px by the pseudo-element.
 */
export function BackdatedBadge({ recordedAt }: { recordedAt: Date | string }): React.JSX.Element {
  const m = useMessages();
  const format = useFormat();
  const tipId = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const pointerRef = useRef('');
  const open = (hovered || focused || tapped) && !dismissed;

  // Escape dismisses it wherever the focus is (the pointer alone can be what keeps it open)
  useEffect(() => {
    if (!open) return;

    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;

      e.stopPropagation();
      setDismissed(true);
    };

    document.addEventListener('keydown', onKey, true);

    return (): void => document.removeEventListener('keydown', onKey, true);
  }, [open]);

  return (
    <span
      className="relative inline-flex"
      // the tooltip is a child of the wrapper: moving the pointer onto it keeps `hovered`
      onPointerEnter={(e) => {
        if (e.pointerType !== 'mouse') return;

        setHovered(true);
        setDismissed(false);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setHovered(false);
      }}
    >
      <button
        type="button"
        aria-describedby={tipId}
        aria-expanded={open}
        className="relative inline-flex items-center gap-1 rounded-full border border-border bg-surface-3 px-2 py-0.5 text-label text-text-muted outline-offset-2 before:absolute before:inset-x-0 before:-inset-y-3 before:content-[''] focus-visible:outline-2 focus-visible:outline-primary"
        onPointerDown={(e) => {
          pointerRef.current = e.pointerType;
        }}
        // a tap focuses the button on some browsers and then clicks it: only keyboard focus opens
        onFocus={(e) => {
          if (!e.currentTarget.matches(':focus-visible')) return;

          setFocused(true);
          setDismissed(false);
        }}
        onBlur={() => {
          setFocused(false);
          setTapped(false);
        }}
        // a mouse already opens it by hovering: only touch, pen and keyboard toggle on click
        onClick={() => {
          if (pointerRef.current !== 'mouse') {
            setTapped((v) => !(v && !dismissed));
            setDismissed(false);
          }

          pointerRef.current = '';
        }}
      >
        <History className="size-3" aria-hidden />
        {m.common.backdated}
      </button>
      <span
        role="tooltip"
        id={tipId}
        data-state={open ? 'open' : 'closed'}
        className={cn(
          open
            && "absolute top-full right-0 z-30 mt-2 w-max max-w-[min(16rem,80vw)] rounded-md border border-border bg-surface-3 px-2 py-1 text-label text-text shadow-md before:absolute before:inset-x-0 before:-top-2 before:h-2 before:content-[''] motion-safe:transition-opacity",
          !open && 'sr-only',
        )}
      >
        {m.common.recordedAt(format.dateTime(new Date(recordedAt)))}
      </span>
    </span>
  );
}
