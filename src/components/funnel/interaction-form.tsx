'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { logInteractionAction } from '@/app/(app)/funnel/actions';
import { useInteractionEffectsConfirm } from '@/components/funnel/interaction-effects-dialog';
import { Button } from '@/components/ui/button';
import { useDisclosure } from '@/components/ui/disclosure';
import { Field, SelectField, TextareaField } from '@/components/ui/field';
import {
  directionLabel,
  interactionLabel,
  interactionTypes,
  outcomeLabel,
} from '@/lib/leads/labels';

/**
 * Interaction fields (quick form and "complete reminder"). Read with
 * `readInteraction`.
 */
export function InteractionFields(): React.JSX.Element {
  const [outcome, setOutcome] = useState('');

  return (
    <>
      <SelectField label="Tipo" name="type" defaultValue="whatsapp">
        {interactionTypes.map((t) => (
          <option key={t} value={t}>
            {interactionLabel[t]}
          </option>
        ))}
      </SelectField>
      <SelectField label="Direção" name="direction" defaultValue="outbound">
        {Object.entries(directionLabel).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Resultado"
        name="outcome"
        value={outcome}
        onChange={(e) => setOutcome(e.target.value)}
        className="sm:col-span-2"
      >
        <option value="">Sem resultado definido</option>
        {Object.entries(outcomeLabel).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </SelectField>
      {outcome === 'meeting_set' && (
        <Field
          label="Data da reunião"
          name="meetingOn"
          type="date"
          required
          help="Cria o lembrete “Preparar diagnóstico” 1 dia útil antes."
          className="sm:col-span-2"
        />
      )}
      {outcome === 'asked_later' && (
        <Field
          label="Retomar em (dias úteis)"
          name="resumeInDays"
          type="number"
          min={1}
          max={250}
          defaultValue={20}
          className="sm:col-span-2"
        />
      )}
      <Field label="Resumo" name="summary" required maxLength={300} className="sm:col-span-2" />
      <TextareaField label="Detalhes (opcional)" name="body" className="sm:col-span-2" />
    </>
  );
}

export interface InteractionFields {
  body: null | string;
  direction: FormDataEntryValue | null;
  meetingOn: string | undefined;
  outcome: FormDataEntryValue | null;
  resumeInDays: number | undefined;
  summary: FormDataEntryValue | null;
  type: FormDataEntryValue | null;
}

export function readInteraction(f: FormData): InteractionFields {
  const resume = String(f.get('resumeInDays') ?? '');

  return {
    type: f.get('type'),
    direction: f.get('direction'),
    outcome: f.get('outcome') || null,
    summary: f.get('summary'),
    body: String(f.get('body') ?? '').trim() || null,
    meetingOn: String(f.get('meetingOn') ?? '') || undefined,
    resumeInDays: resume ? Number(resume) : undefined,
  };
}

/**
 * Quick interaction creation (SPEC 6.3). The effects on status and stage belong
 * to the service (PLAN D3).
 */
export function InteractionForm({
  leadId,
  disabled,
  submitLabel = 'Registrar interação',
}: {
  disabled?: boolean;
  leadId: string;
  submitLabel?: string;
}): React.JSX.Element {
  const disclosure = useDisclosure();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [key, setKey] = useState(0); // resets the form after saving
  const { confirm, dialog } = useInteractionEffectsConfirm();

  // while saving (including the effects dialog) the panel must stay visible
  useEffect(() => disclosure?.setBusy(pending), [disclosure, pending]);

  return (
    <>
      <form
        key={key}
        className="grid gap-3 rounded-md border border-border bg-surface-1 p-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();

          const f = new FormData(e.currentTarget);

          start(async () => {
            const c = await confirm({
              leadId,
              type: String(f.get('type')),
              direction: String(f.get('direction')),
            });

            if (c.kind === 'cancel') return;

            const r = await logInteractionAction({
              leadId,
              ...readInteraction(f),
              decision: c.decision,
            });

            if (!r.ok) {
              toast.error(r.error);

              return;
            }

            toast.success(
              r.reminders
                ? `Interação registrada. ${r.reminders} ${r.reminders === 1 ? 'lembrete criado' : 'lembretes criados'}.`
                : 'Interação registrada',
            );
            setKey((k) => k + 1);
            router.refresh();
            disclosure?.close();
          });
        }}
      >
        <InteractionFields />
        <div className="flex justify-end gap-2 sm:col-span-2">
          {disclosure && (
            <Button type="button" variant="secondary" disabled={pending} onClick={disclosure.close}>
              Fechar
            </Button>
          )}
          <Button type="submit" loading={pending} disabled={disabled}>
            {submitLabel}
          </Button>
        </div>
      </form>
      {dialog}
    </>
  );
}
