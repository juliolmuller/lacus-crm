'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { saveStatusAutomationAction } from '@/app/(app)/settings/actions';
import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { type AutomationMode, type StatusAutomation } from '@/lib/validation/settings';

const modes: readonly AutomationMode[] = ['ask', 'auto', 'off'];

const effects = [
  'interactionOutbound',
  'interactionInbound',
  'stageLeadStatus',
] as const satisfies ReadonlyArray<keyof StatusAutomation>;

/**
 * Status automation: one mode (ask, apply, do not apply) per effect.
 */
export function StatusAutomationSettings({
  initial,
}: {
  initial: StatusAutomation;
}): React.JSX.Element {
  const t = useMessages().settings.automation;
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

          toast.success(t.saved);
          router.refresh();
        });
      }}
    >
      {effects.map((effect) => {
        const helpId = `${baseId}-${effect}`;

        return (
          <fieldset key={effect} aria-describedby={helpId} className="flex flex-col gap-2">
            <legend className="text-body mb-1 font-medium">{t.effect[effect].legend}</legend>
            <p id={helpId} className="text-label text-text-muted">
              {t.effect[effect].help}
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {modes.map((mode) => (
                <label
                  key={mode}
                  className="flex min-h-11 items-center gap-2 rounded-md border border-border px-3 py-2 has-[:checked]:border-primary has-[:checked]:ring-1 has-[:checked]:ring-primary has-[:checked]:font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring"
                >
                  <input
                    type="radio"
                    name={effect}
                    value={mode}
                    checked={values[effect] === mode}
                    onChange={() => setValues((v) => ({ ...v, [effect]: mode }))}
                    className="size-4 shrink-0 accent-primary focus-visible:outline-none"
                  />
                  <span className="text-body">{t.mode[mode]}</span>
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          {t.save}
        </Button>
      </div>
    </form>
  );
}
