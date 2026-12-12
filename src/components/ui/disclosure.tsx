'use client';

import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface DisclosureApi {
  /**
   * Collapses the panel and returns focus to the trigger (always, even while
   * busy).
   */
  close: () => void;
  /**
   * A form that is saving marks the disclosure busy: Escape and the trigger
   * stop collapsing it, so a confirmation dialog that opens meanwhile is never
   * left inside a `display: none` panel (it would be invisible yet modal).
   */
  setBusy: (busy: boolean) => void;
}

const DisclosureContext = createContext<DisclosureApi | null>(null);

/**
 * Lets a child of a `Disclosure` collapse it (and return focus to the trigger).
 * Returns `null` outside a `Disclosure`, so shared forms behave as before
 * there.
 */
export function useDisclosure(): DisclosureApi | null {
  return use(DisclosureContext);
}

/**
 * Inline disclosure for creation forms placed next to read-only data
 * (DESIGN.md, "Disclosure forms"). The trigger stays visible and toggles the
 * panel; the panel is always mounted and hidden with `hidden`, so drafts
 * survive collapsing. Escape collapses it, except for events coming from a
 * dialog inside the panel, and neither Escape nor the trigger collapses it
 * while a child reports it is busy (`setBusy`). Optional `actions` render
 * beside the trigger on the same row; Escape from them does not collapse the
 * panel.
 */
export function Disclosure({
  label,
  disabled,
  className,
  actions,
  children,
}: {
  /**
   * Controls rendered on the trigger row; Escape from them does not collapse
   * the panel.
   */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  label: string;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);

  const close = useCallback((): void => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  const setBusy = useCallback((busy: boolean): void => {
    busyRef.current = busy;
  }, []);

  const api = useMemo(() => ({ close, setBusy }), [close, setBusy]);

  useEffect(() => {
    const el = wrapperRef.current;

    if (!el || !open) return;

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented || busyRef.current) return;

      if (e.target instanceof Element && e.target.closest('dialog')) return;

      if (e.target instanceof Node && actionsRef.current?.contains(e.target)) return;

      e.preventDefault();
      close();
    };

    el.addEventListener('keydown', onKeyDown);

    return (): void => el.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  const trigger = (
    <Button
      ref={triggerRef}
      variant="primary"
      size="lg"
      className="self-start"
      aria-expanded={open}
      aria-controls={panelId}
      disabled={disabled}
      onClick={() => {
        if (!open) setOpen(true);
        else if (!busyRef.current) close();
      }}
    >
      {label}
    </Button>
  );

  return (
    <DisclosureContext value={api}>
      <div ref={wrapperRef} className={cn('flex flex-col gap-3', className)}>
        {actions ? (
          <div className="flex flex-wrap items-start gap-2">
            {trigger}
            <div ref={actionsRef} className="min-w-0 grow">
              {actions}
            </div>
          </div>
        ) : (
          trigger
        )}
        <div id={panelId} hidden={!open}>
          {children}
        </div>
      </div>
    </DisclosureContext>
  );
}
