'use client';

import { useCallback, useId, useRef, useState } from 'react';
import { toast } from 'sonner';

import { previewInteractionAction } from '@/app/(app)/funnel/actions';
import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { type InteractionPrompt } from '@/lib/services/status-automation';
import { type InteractionDecision } from '@/lib/validation/settings';

import { RememberChoice } from './remember-choice';

export type Confirmation = { decision?: InteractionDecision; kind: 'proceed' } | { kind: 'cancel' };

interface Subject {
  direction: string;
  leadId: string;
  type: string;
}

/**
 * `ask` mode: before recording an interaction, shows the stage and status
 * changes it would cause and lets the owner apply, just record or cancel.
 * `confirm` resolves `proceed` (with the decision, if there was a dialog) or
 * `cancel`.
 */
export function useInteractionEffectsConfirm(): {
  confirm: (s: Subject) => Promise<Confirmation>;
  dialog: React.JSX.Element;
} {
  const m = useMessages();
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
      resolverRef.current?.({ kind: 'cancel' }); // a pending dialog is never left without an answer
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
      title={m.funnel.effects.title}
      initialFocus={applyRef}
      describedBy={listId}
    >
      <div id={listId} className="space-y-2 text-body">
        <p>{m.funnel.effects.intro}</p>
        <ul className="list-disc space-y-1 pl-5">
          {prompt?.deal && (
            <li>
              {m.funnel.effects.moveDeal(
                prompt.deal.from ?? m.funnel.effects.previousStage,
                prompt.deal.to ?? m.funnel.effects.previousStage,
              )}
            </li>
          )}
          {prompt?.leadStatus && (
            <li>
              {m.funnel.effects.changeStatus(
                m.labels.status[prompt.leadStatus.from],
                m.labels.status[prompt.leadStatus.to],
              )}
            </li>
          )}
        </ul>
      </div>
      <RememberChoice checked={remember} onChange={setRemember} />
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button ref={applyRef} type="button" size="lg" onClick={() => choose(true)}>
          {m.funnel.effects.apply}
        </Button>
        <Button type="button" variant="secondary" size="lg" onClick={() => choose(false)}>
          {m.funnel.effects.onlyLog}
        </Button>
        <Button type="button" variant="ghost" size="lg" onClick={() => settle({ kind: 'cancel' })}>
          {m.common.cancel}
        </Button>
      </div>
    </Dialog>
  );

  return { confirm, dialog };
}
