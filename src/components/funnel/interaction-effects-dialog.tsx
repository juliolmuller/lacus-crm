'use client';

import { useCallback, useId, useRef, useState } from 'react';
import { toast } from 'sonner';

import { previewInteractionAction } from '@/app/(app)/funil/actions';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { statusLabel } from '@/lib/leads/labels';
import { type InteractionPrompt } from '@/lib/services/status-automation';
import { type InteractionDecision } from '@/lib/validation/settings';

export type Confirmation = { decision?: InteractionDecision; kind: 'proceed' } | { kind: 'cancel' };

interface Subject {
  direction: string;
  leadId: string;
  type: string;
}

/**
 * Modo `ask`: antes de registrar uma interação, mostra as mudanças de etapa e
 * de status que ela causaria e deixa o dono aplicar, só registrar ou cancelar.
 * `confirm` resolve `proceed` (com a decisão, se houve diálogo) ou `cancel`.
 */
export function useInteractionEffectsConfirm(): {
  confirm: (s: Subject) => Promise<Confirmation>;
  dialog: React.JSX.Element;
} {
  const [prompt, setPrompt] = useState<InteractionPrompt | null>(null);
  const [remember, setRemember] = useState(false);
  const resolverRef = useRef<((c: Confirmation) => void) | null>(null);
  const applyRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  const settle = useCallback((c: Confirmation): void => {
    resolverRef.current?.(c);
    resolverRef.current = null;
    setPrompt(null);
    setRemember(false);
  }, []);

  const confirm = useCallback(async (s: Subject): Promise<Confirmation> => {
    const r = await previewInteractionAction(s);

    if (!r.ok) {
      toast.error(r.error);

      return { kind: 'cancel' };
    }

    if (!r.prompt) return { kind: 'proceed' };

    return new Promise<Confirmation>((resolve) => {
      resolverRef.current?.({ kind: 'cancel' }); // um diálogo pendente nunca fica sem resposta
      resolverRef.current = resolve;
      setPrompt(r.prompt);
    });
  }, []);

  const choose = (apply: boolean): void =>
    settle({ kind: 'proceed', decision: { apply, remember } });

  const dialog = (
    <Dialog
      open={prompt !== null}
      onClose={() => settle({ kind: 'cancel' })}
      title="Aplicar as mudanças desta interação?"
      initialFocus={applyRef}
      describedBy={listId}
    >
      <div id={listId} className="space-y-2 text-body">
        <p>Esta interação pode mudar:</p>
        <ul className="list-disc space-y-1 pl-5">
          {prompt?.deal && (
            <li>
              Mover a negociação de {prompt.deal.from} para {prompt.deal.to}
            </li>
          )}
          {prompt?.leadStatus && (
            <li>
              Alterar o status do lead de {statusLabel[prompt.leadStatus.from]} para{' '}
              {statusLabel[prompt.leadStatus.to]}
            </li>
          )}
        </ul>
      </div>
      <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 text-body">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
          className="size-5"
        />
        Não mostrar esta mensagem novamente
      </label>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button ref={applyRef} type="button" size="lg" onClick={() => choose(true)}>
          Aplicar mudanças
        </Button>
        <Button type="button" variant="secondary" size="lg" onClick={() => choose(false)}>
          Só registrar a interação
        </Button>
        <Button type="button" variant="ghost" size="lg" onClick={() => settle({ kind: 'cancel' })}>
          Cancelar
        </Button>
      </div>
    </Dialog>
  );

  return { confirm, dialog };
}
