'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { placeMenu } from '@/lib/menu-position';

export interface MenuItem {
  id: string;
  label: string;
  onSelect: () => void;
}

interface Props {
  align?: 'end' | 'start';
  className?: string;
  icon: React.ReactNode;
  items: MenuItem[];
  label: string;
  menuLabel?: string;
  title?: string;
}

type Focus = 'first' | 'last';

/**
 * Icon button that opens a menu (`role="menu"`) in a portal on `body`, so it is
 * not clipped by scrolling columns nor trapped in transformed elements.
 */
export function MenuButton({
  label,
  title,
  icon,
  items,
  align = 'end',
  className,
  menuLabel,
}: Props): React.JSX.Element {
  const menuId = useId();
  const triggerId = useId();
  const [open, setOpen] = useState(false);
  const [focusAt, setFocusAt] = useState<Focus>('first');
  const [pos, setPos] = useState<{ left: number; maxHeight?: number; top: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const itemEls = useCallback(
    (): HTMLButtonElement[] =>
      Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
    [],
  );

  function show(at: Focus): void {
    setFocusAt(at);
    setPos(null);
    setOpen(true);
  }

  function close(returnFocus: boolean): void {
    setOpen(false);

    if (returnFocus) triggerRef.current?.focus();
  }

  // Closing from outside (click, scroll, resize): if the focus was in the menu, it must not
  // get lost on `body` when the menu unmounts; `preventScroll` so it does not fight the scroll.
  const dismiss = useCallback((): void => {
    const hadFocus = menuRef.current?.contains(document.activeElement) ?? false;

    setOpen(false);

    if (hadFocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    if (!open || !menuRef.current || !triggerRef.current) return;

    const box = menuRef.current.getBoundingClientRect();
    const result = placeMenu(
      triggerRef.current.getBoundingClientRect(),
      { width: box.width, height: menuRef.current.scrollHeight + 2 },
      { width: window.innerWidth, height: window.innerHeight },
      { align },
    );

    // eslint-disable-next-line @eslint-react/set-state-in-effect -- the menu must be measured after mount before it can be placed
    setPos({ left: result.left, top: result.top, maxHeight: result.maxHeight });
  }, [open, align]);

  const placed = pos !== null;

  useEffect(() => {
    if (!open || !placed) return;

    const list = itemEls();

    (focusAt === 'first' ? list[0] : list.at(-1))?.focus();
  }, [open, placed, focusAt, itemEls]);

  useEffect(() => {
    if (!open) return;

    const start = triggerRef.current?.getBoundingClientRect();
    const onPointerDown = (e: PointerEvent): void => {
      const target = e.target as Node;

      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;

      dismiss();
    };
    // Only closes if the button actually moved (avoids closing on minimal scroll adjustments).
    const onScroll = (): void => {
      const now = triggerRef.current?.getBoundingClientRect();

      if (!start || !now || Math.abs(now.top - start.top) + Math.abs(now.left - start.left) > 1) {
        dismiss();
      }
    };
    const onResize = (): void => dismiss();

    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);

    return (): void => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, dismiss]);

  function onMenuKeyDown(e: React.KeyboardEvent): void {
    e.stopPropagation();

    const list = itemEls();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const go = (i: number): void => {
      e.preventDefault();
      list[(i + list.length) % list.length]?.focus();
    };

    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(-1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    } else if (e.key === 'Tab') {
      // The menu lives at the end of `body`: returns the focus to the button (without `preventDefault`) so Tab
      // continues from there, in the page's logical order, instead of leaving the document.
      close(true);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-label={label}
        title={title}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={items.length === 0}
        className={className}
        onClick={() => (open ? close(false) : show('first'))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            show('first');
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            show('last');
          }
        }}
      >
        {icon}
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-orientation="vertical"
              aria-label={menuLabel}
              aria-labelledby={menuLabel ? undefined : triggerId}
              tabIndex={-1}
              onKeyDown={onMenuKeyDown}
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                left: pos?.left ?? 0,
                top: pos?.top ?? 0,
                maxHeight: pos?.maxHeight,
                visibility: pos ? 'visible' : 'hidden',
              }}
              className="fixed z-30 max-w-[min(18rem,calc(100vw-1rem))] min-w-44 overflow-y-auto rounded-md border border-border bg-surface-2 py-1 shadow-e2"
            >
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="flex min-h-11 w-full items-center px-3 text-left text-body text-text hover:bg-surface-3 focus-visible:outline-offset-[-2px]"
                  onClick={() => {
                    close(true);
                    item.onSelect();
                  }}
                >
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
