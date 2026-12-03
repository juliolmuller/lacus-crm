'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { saveStatusAutomationAction } from '@/app/(app)/configuracoes/actions';
import { Button } from '@/components/ui/button';
import { type AutomationMode, type StatusAutomation } from '@/lib/validation/settings';

const modes: ReadonlyArray<{ label: string; value: AutomationMode }> = [
  { value: 'ask', label: 'Perguntar' },
  { value: 'auto', label: 'Aplicar automaticamente' },
  { value: 'off', label: 'Não aplicar' },
];

const effects: ReadonlyArray<{ help: string; key: keyof StatusAutomation; legend: string }> = [
  {
    key: 'interactionOutbound',
    legend:
      'Ao registrar uma interação enviada, avançar a negociação para Abordado e atualizar o status do lead',
    help: 'Vale para interações registradas no app, inclusive ao concluir um lembrete. A negociação só avança se estiver antes de Abordado.',
  },
  {
    key: 'interactionInbound',
    legend:
      'Ao registrar uma resposta do lead, avançar a negociação para Em conversa e atualizar o status do lead',
    help: 'Vale para respostas registradas no app. A negociação só avança se estiver antes de Em conversa.',
  },
  {
    key: 'stageLeadStatus',
    legend: 'Ao mover a negociação de etapa, atualizar o status do lead',
    help: 'Vale ao mover entre etapas abertas no quadro. Ganho, Perdido e reabrir sempre atualizam o status.',
  },
];

/**
 * Automação de status: um modo (perguntar, aplicar, não aplicar) por efeito.
 */
export function StatusAutomationSettings({
  initial,
}: {
  initial: StatusAutomation;
}): React.JSX.Element {
  const router = useRouter();
  const baseId = useId();
  const [values, setValues] = useState<StatusAutomation>(initial);
  const [pending, start] = useTransition();

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveStatusAutomationAction(values);

          if (!r.ok) {
            toast.error(r.error);

            return;
          }

          toast.success('Automação de status salva');
          router.refresh();
        });
      }}
    >
      {effects.map((effect) => {
        const helpId = `${baseId}-${effect.key}`;

        return (
          <fieldset key={effect.key} aria-describedby={helpId} className="flex flex-col gap-2">
            <legend className="text-body mb-1 font-medium">{effect.legend}</legend>
            <p id={helpId} className="text-label text-text-muted">
              {effect.help}
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {modes.map((mode) => (
                <label
                  key={mode.value}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 has-[:checked]:border-primary has-[:checked]:ring-1 has-[:checked]:ring-primary has-[:checked]:font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring"
                >
                  <input
                    type="radio"
                    name={effect.key}
                    value={mode.value}
                    checked={values[effect.key] === mode.value}
                    onChange={() => setValues((v) => ({ ...v, [effect.key]: mode.value }))}
                    className="size-4 shrink-0 accent-primary focus-visible:outline-none"
                  />
                  <span className="text-body">{mode.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          Salvar automação
        </Button>
      </div>
    </form>
  );
}
