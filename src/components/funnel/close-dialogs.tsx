'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { loseDealAction, winDealAction } from '@/app/(app)/funnel/actions';
import { useInputHint, useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, SelectField, TextareaField } from '@/components/ui/field';
import { lossReasons } from '@/lib/funnel/status-sync';

export interface Closing {
  dealId: string;
  kind: 'lost' | 'won';
  title: string;
  value: null | string;
}

const today = (): string =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());

/**
 * Won (final value + date) and Lost (reason + text): required when dropping
 * into those columns.
 */
export function CloseDialogs({
  closing,
  onClose,
  onDone,
}: {
  closing: Closing | null;
  onClose: () => void;
  onDone: () => void;
}): null | React.JSX.Element {
  const m = useMessages();
  const hint = useInputHint();
  const [pending, start] = useTransition();
  const [reason, setReason] = useState('');

  if (!closing) return null; // the field state is born on each open

  const submit = (fn: () => Promise<{ error?: string; ok: boolean }>, ok: string): void =>
    start(async () => {
      const r = await fn().catch(() => ({ ok: false, error: m.errors.offline }));

      if (!r.ok) {
        toast.error(r.error ?? m.errors.unknown);

        return;
      }

      toast.success(ok);
      onDone();
    });

  return closing.kind === 'won' ? (
    <Dialog open onClose={onClose} title={m.funnel.close.won} description={closing.title}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();

          const f = new FormData(e.currentTarget);

          submit(
            () => winDealAction(closing.dealId, String(f.get('value')), String(f.get('date'))),
            m.funnel.close.wonDone,
          );
        }}
      >
        <Field
          label={m.funnel.close.finalValue}
          name="value"
          // typed and parsed in the Brazilian format in every language (DECISIONS "Runtime language")
          defaultValue={
            closing.value
              ? Number(closing.value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })
              : ''
          }
          inputMode="decimal"
          help={hint.money}
          required
        />
        <Field
          label={m.funnel.close.closedOn}
          name="date"
          type="date"
          defaultValue={today()}
          required
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {m.common.cancel}
          </Button>
          <Button type="submit" loading={pending}>
            {m.funnel.close.confirmWon}
          </Button>
        </div>
      </form>
    </Dialog>
  ) : (
    <Dialog open onClose={onClose} title={m.funnel.close.lost} description={closing.title}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();

          const f = new FormData(e.currentTarget);

          submit(
            () => loseDealAction(closing.dealId, reason, String(f.get('note'))),
            m.funnel.close.lostDone,
          );
        }}
      >
        <SelectField
          label={m.funnel.close.reason}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
        >
          <option value="" disabled>
            {m.funnel.close.choose}
          </option>
          {lossReasons.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </SelectField>
        {reason === 'Não contatar' && (
          <p role="note" className="rounded-md border border-danger/40 bg-danger/10 p-3 text-body">
            {m.funnel.close.dncNotice}
          </p>
        )}
        <TextareaField label={m.funnel.close.details} name="note" maxLength={500} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {m.common.cancel}
          </Button>
          <Button type="submit" variant="destructive" loading={pending} disabled={!reason}>
            {m.funnel.close.confirmLost}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
