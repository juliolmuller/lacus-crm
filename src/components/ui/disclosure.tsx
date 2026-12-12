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
  close: () => void;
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
 * dialog inside the panel.
 */
export function Disclosure({
  label,
  disabled,
  className,
  children,
}: {
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  label: string;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const close = useCallback((): void => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  const api = useMemo(() => ({ close }), [close]);

  useEffect(() => {
    const el = wrapperRef.current;

    if (!el || !open) return;

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;

      if (e.target instanceof Element && e.target.closest('dialog')) return;

      e.preventDefault();
      close();
    };

    el.addEventListener('keydown', onKeyDown);

    return (): void => el.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  return (
    <DisclosureContext value={api}>
      <div ref={wrapperRef} className={cn('flex flex-col gap-3', className)}>
        <Button
          ref={triggerRef}
          variant="primary"
          size="lg"
          className="self-start"
          aria-expanded={open}
          aria-controls={panelId}
          disabled={disabled}
          onClick={() => (open ? close() : setOpen(true))}
        >
          {label}
        </Button>
        <div id={panelId} hidden={!open}>
          {children}
        </div>
      </div>
    </DisclosureContext>
  );
}
