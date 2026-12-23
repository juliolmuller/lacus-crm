'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';

import { updateDealAction } from '@/app/(app)/funnel/actions';
import { useInputHint, useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Field, TextareaField } from '@/components/ui/field';

interface Props {
  deal: {
    expectedCloseOn: null | string;
    notes: null | string;
    probability: null | number;
    serviceType: null | string;
    title: string;
    value: null | string;
  };
  id: string;
}

/**
 * Editable deal data (SPEC 6.3).
 */
export function DealForm({ id, deal }: Props): React.JSX.Element {
  const m = useMessages();
  const hint = useInputHint();
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();

        const fd = new FormData(e.currentTarget);

        start(async () => {
          const r = await updateDealAction(id, fd);

          if (!r.ok) {
            toast.error(r.error);

            return;
          }

          toast.success(m.funnel.form.saved);
          router.refresh();
        });
      }}
    >
      <Field
        label={m.funnel.form.title}
        name="title"
        defaultValue={deal.title}
        required
        maxLength={200}
        className="sm:col-span-2"
      />
      <Field
        label={m.funnel.form.value}
        name="value"
        inputMode="decimal"
        help={hint.money}
        // typed and parsed in the Brazilian format in every language (DECISIONS "Runtime language")
        defaultValue={
          deal.value ? Number(deal.value).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : ''
        }
      />
      <Field
        label={m.funnel.form.probability}
        name="probability"
        type="number"
        min={0}
        max={100}
        defaultValue={deal.probability ?? ''}
      />
      <Field
        label={m.funnel.form.serviceType}
        name="serviceType"
        defaultValue={deal.serviceType ?? ''}
        maxLength={100}
      />
      <Field
        label={m.funnel.form.expectedCloseOn}
        name="expectedCloseOn"
        type="date"
        defaultValue={deal.expectedCloseOn ?? ''}
      />
      <TextareaField
        label={m.funnel.form.notes}
        name="notes"
        defaultValue={deal.notes ?? ''}
        className="sm:col-span-2"
      />
      <div className="flex justify-end sm:col-span-2">
        <Button type="submit" loading={pending}>
          {m.funnel.form.submit}
        </Button>
      </div>
    </form>
  );
}
