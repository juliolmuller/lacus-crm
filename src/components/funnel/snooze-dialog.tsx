'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { snoozeDealAction } from '@/app/(app)/funnel/actions';
import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { formatResumeDate } from '@/lib/format';
import {
  addDays,
  addOneYear,
  dealSnoozePresetDate,
  dealSnoozePresets,
  validateSnoozeUntil,
} from '@/lib/funnel/deal-snooze';

const movedLabel = (n: number): string =>
  n === 0 ? 'Nenhum lembrete movido.' : n === 1 ? '1 lembrete movido.' : `${n} lembretes movidos.`;

interface Props {
  current: null | string;
  dealId: string;
  onClose: () => void;
  /**
   * Runs after a successful postponement, before the refresh.
   */
  onDone?: () => void;
  title: string;
  today: string;
}

/**
 * Dialog to postpone a deal (or change its resume date when `current` is set).
 * The form lives in a child that mounts on each open, so the field and the
 * error always start fresh (a canceled draft never comes back).
 */
export function SnoozeDealDialog({
  open,
  ...props
}: { open: boolean } & Props): null | React.JSX.Element {
  return open ? <SnoozeDealForm {...props} /> : null;
}

function SnoozeDealForm({
  dealId,
  title,
  today,
  current,
  onClose,
  onDone,
}: Props): React.JSX.Element {
  const m = useMessages();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [until, setUntil] = useState(current ?? '');
  const [error, setError] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);
  // false once this form session is over (canceled, or closed some other way): a request
  // that finishes later must not close a dialog the user has since reopened
  const liveRef = useRef(true);

  useEffect(() => {
    liveRef.current = true;

    return (): void => {
      liveRef.current = false;
    };
  }, []);

  const submit = (): void => {
    if (pending) return; // Enter in the field must not resubmit while a request is running

    const invalid = validateSnoozeUntil(until, today);

    if (invalid) {
      setError(m.errors[invalid]);
      inputRef.current?.focus();

      return;
    }

    setError(undefined);
    start(async () => {
      const r = await snoozeDealAction({ dealId, until }).catch(() => ({
        ok: false as const,
        error: 'Sem conexão. Tente de novo.',
      }));

      if (!r.ok) {
        toast.error(r.error);

        return;
      }

      toast.success(
        `Negociação adiada até ${formatResumeDate(r.until, today)}. ${movedLabel(r.remindersMoved)}`,
      );
      router.refresh(); // the postponement is committed whether or not this form is still open

      if (!liveRef.current) return;

      onDone?.();
      onClose();
    });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={current ? 'Alterar data de retomada' : 'Adiar negociação'}
      description={title}
      describedBy="snooze-help"
      initialFocus={inputRef}
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <p id="snooze-help" className="text-body text-text-muted">
          Os lembretes abertos desta negociação serão movidos para a nova data, mantendo a distância
          entre eles.
        </p>
        <div role="group" aria-label="Escolhas rápidas" className="flex flex-wrap gap-2">
          {dealSnoozePresets.map((p) => (
            <Button
              key={p}
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => {
                setUntil(dealSnoozePresetDate(p, today));
                setError(undefined);
              }}
            >
              {m.labels.dealSnooze[p]}
            </Button>
          ))}
        </div>
        <Field
          ref={inputRef}
          label="Data de retomada"
          name="until"
          type="date"
          required
          min={addDays(today, 1)}
          max={addOneYear(today)}
          value={until}
          onChange={(e) => {
            setUntil(e.target.value);
            setError(undefined);
          }}
          error={error}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="lg" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="lg" loading={pending}>
            {current ? 'Salvar data' : 'Adiar'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
