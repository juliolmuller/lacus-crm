'use client';

import { CalendarClock, PauseCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { unsnoozeDealAction } from '@/app/(app)/funnel/actions';
import { Button } from '@/components/ui/button';
import { formatResumeDate } from '@/lib/format';
import { isDealActive } from '@/lib/funnel/deal-snooze';

import { SnoozeDealDialog } from './snooze-dialog';

/**
 * Postpone button for an active open deal, or the "Adiada até" banner with
 * "Alterar data" and "Reativar agora". The parent renders it only for open
 * deals.
 */
export function DealSnoozeControls({
  dealId,
  title,
  snoozedUntil,
  today,
}: {
  dealId: string;
  snoozedUntil: null | string;
  title: string;
  today: string;
}): React.JSX.Element {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [dialog, setDialog] = useState(false);
  const actedRef = useRef(false); // an action just ran: restore focus once the view swaps
  const closedRef = useRef(false); // the dialog just closed: give focus back to its trigger
  const postponeBtnRef = useRef<HTMLButtonElement>(null);
  const changeBtnRef = useRef<HTMLButtonElement>(null);
  const active = isDealActive(snoozedUntil, today);

  useEffect(() => {
    if (!actedRef.current) return;

    actedRef.current = false;
    (active ? postponeBtnRef : changeBtnRef).current?.focus();
  }, [active, snoozedUntil]);

  useEffect(() => {
    if (dialog || !closedRef.current) return;

    closedRef.current = false;
    (active ? postponeBtnRef : changeBtnRef).current?.focus();
  }, [dialog, active]);

  const reactivate = (): void =>
    start(async () => {
      const r = await unsnoozeDealAction(dealId).catch(() => ({
        ok: false as const,
        error: 'Sem conexão. Tente de novo.',
      }));

      if (!r.ok) {
        toast.error(r.error);

        return;
      }

      actedRef.current = true;
      toast.success('Negociação reativada.');
      router.refresh();
    });

  // The form unmounts instead of calling `dialog.close()`, so the browser does
  // not restore focus on Cancel, the ✕ or the backdrop: do it in the effect above
  const close = (): void => {
    closedRef.current = true;
    setDialog(false);
  };

  return (
    <>
      {active ? (
        <div>
          <Button
            ref={postponeBtnRef}
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => setDialog(true)}
          >
            <CalendarClock className="size-4" aria-hidden />
            Adiar negociação
          </Button>
        </div>
      ) : (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-md border border-border-strong bg-surface-3 p-3"
        >
          <PauseCircle className="size-5 shrink-0 text-text-muted" aria-hidden />
          <p className="text-body font-medium">
            Adiada até {formatResumeDate(snoozedUntil ?? today, today)}
          </p>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button
              ref={changeBtnRef}
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setDialog(true)}
            >
              Alterar data
            </Button>
            <Button type="button" variant="ghost" size="lg" loading={pending} onClick={reactivate}>
              Reativar agora
            </Button>
          </div>
        </div>
      )}
      <SnoozeDealDialog
        dealId={dealId}
        title={title}
        today={today}
        current={active ? null : snoozedUntil}
        open={dialog}
        onClose={close}
        onDone={() => {
          actedRef.current = true;
        }}
      />
    </>
  );
}
