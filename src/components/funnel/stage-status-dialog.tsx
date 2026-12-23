'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { type StatusChange } from '@/lib/funnel/status-sync';
import { type InteractionDecision } from '@/lib/validation/settings';

import { RememberChoice } from './remember-choice';

interface Prompt {
  change: StatusChange;
  stageName: string;
}

const dismissed: InteractionDecision = { apply: false, remember: false };

/**
 * `ask` mode: the deal was already moved; asks whether the lead status should
 * follow the stage. Esc, the backdrop and ✕ count as "only move" without saving
 * the choice.
 */
export function useStageLeadStatusConfirm(): {
  ask: (p: Prompt) => Promise<InteractionDecision>;
  dialog: React.JSX.Element;
  open: boolean;
} {
  const m = useMessages();
  const [prompt, setPrompt] = useState<null | Prompt>(null);
  const [remember, setRemember] = useState(false);
  const resolverRef = useRef<((d: InteractionDecision) => void) | null>(null);
  const applyRef = useRef<HTMLButtonElement>(null);
  const descId = useId();

  useEffect(
    () => (): void => {
      resolverRef.current?.(dismissed); // unmounted with the dialog open: whoever is waiting goes on as "only move"
      resolverRef.current = null;
    },
    [],
  );

  const settle = useCallback((d: InteractionDecision): void => {
    resolverRef.current?.(d);
    resolverRef.current = null;
    setPrompt(null);
    setRemember(false);
  }, []);

  const ask = useCallback(
    (p: Prompt): Promise<InteractionDecision> =>
      new Promise((resolve) => {
        resolverRef.current?.(dismissed); // a pending dialog is never left without an answer
        resolverRef.current = resolve;
        setRemember(false);
        setPrompt(p);
      }),
    [],
  );

  const dialog = (
    <Dialog
      open={prompt !== null}
      onClose={() => settle(dismissed)}
      title={m.funnel.stageStatus.title}
      initialFocus={applyRef}
      describedBy={descId}
    >
      <div id={descId} className="space-y-2 text-body">
        <p>{m.funnel.stageStatus.moved(prompt?.stageName ?? '')}</p>
        <ul className="list-disc space-y-1 pl-5">
          {prompt && (
            <li>
              {m.funnel.effects.changeStatus(
                m.labels.status[prompt.change.from],
                m.labels.status[prompt.change.to],
              )}
            </li>
          )}
        </ul>
      </div>
      <RememberChoice checked={remember} onChange={setRemember} />
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button
          ref={applyRef}
          type="button"
          size="lg"
          onClick={() => settle({ apply: true, remember })}
        >
          {m.funnel.stageStatus.apply}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={() => settle({ apply: false, remember })}
        >
          {m.funnel.stageStatus.onlyMove}
        </Button>
      </div>
    </Dialog>
  );

  return { ask, dialog, open: prompt !== null };
}
