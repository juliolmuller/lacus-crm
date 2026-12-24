'use client';

import { Ban, Check } from 'lucide-react';
import { useRef, useState } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Disclosure, useDisclosure } from '@/components/ui/disclosure';
import { Field } from '@/components/ui/field';

const card = 'flex flex-col gap-4 rounded-lg border border-border bg-surface-1 p-4';
const backdrop = 'absolute inset-0 bg-black/50';
// the labels sit above the backdrops so they stay readable (a dimmed label would lose contrast)
const chip = 'absolute rounded-sm border border-border bg-surface-1 px-1.5 py-0.5';

function DemoForm(): React.JSX.Element {
  const m = useMessages();
  const t = m.designSystem.overlays;
  const disclosure = useDisclosure();

  return (
    <div className="flex flex-col gap-3">
      <Field label={t.summary} placeholder={t.summaryPlaceholder} />
      <div className="flex gap-2">
        <Button size="lg" onClick={disclosure?.close}>
          {m.common.save}
        </Button>
        <Button variant="secondary" size="lg" onClick={disclosure?.close}>
          {m.common.cancel}
        </Button>
      </div>
    </div>
  );
}

/**
 * Do/avoid demo of the single-backdrop rule (DESIGN.md, "Overlays"). The "do"
 * side is interactive; the "avoid" side is a static drawing, the page never
 * stacks two dialogs.
 */
export function OverlaysDemo(): React.JSX.Element {
  const m = useMessages();
  const t = m.designSystem.overlays;
  const focusStepRef = useRef(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);

  const closeDialog = (): void => {
    setDialogOpen(false);
    setStep(1);
  };

  // The step content is remounted (`key`), so focus moves to the new step label (see its `ref`):
  // it must not fall to <body> nor stay on a button that now means something else.
  const goTo = (next: 1 | 2): void => {
    focusStepRef.current = true;
    setStep(next);
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body text-text-muted">{t.intro}</p>
      <div className="grid gap-4 md:grid-cols-2">
        <div className={card}>
          <h3 className="text-section flex items-center gap-2">
            <Check className="size-5" aria-hidden />
            {t.do}
          </h3>
          <Disclosure label={t.log}>
            <DemoForm />
          </Disclosure>
          <div className="flex flex-col gap-2">
            <Button
              variant="secondary"
              size="lg"
              onClick={() => setDialogOpen(true)}
              className="self-start"
            >
              {t.openSteps}
            </Button>
            <p className="text-body text-text-muted">{t.stepsText}</p>
          </div>
          <Dialog open={dialogOpen} onClose={closeDialog} title={t.log}>
            <div key={step} className="flex flex-col gap-4">
              <p
                ref={(el) => {
                  if (el && focusStepRef.current) {
                    focusStepRef.current = false;
                    el.focus();
                  }
                }}
                tabIndex={-1}
                className="text-label text-text-muted"
              >
                {t.step(step)}
              </p>
              {step === 1 ? (
                <>
                  <Field label={t.summary} placeholder={t.summaryPlaceholder} />
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" size="lg" onClick={closeDialog}>
                      {m.common.cancel}
                    </Button>
                    <Button size="lg" onClick={() => goTo(2)}>
                      {t.next}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-body text-text">{t.confirm}</p>
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" size="lg" onClick={() => goTo(1)}>
                      {t.back}
                    </Button>
                    <Button size="lg" onClick={closeDialog}>
                      {t.finish}
                    </Button>
                  </div>
                </>
              )}
            </div>
          </Dialog>
        </div>
        <div className={card}>
          <h3 className="text-section flex items-center gap-2">
            <Ban className="size-5" aria-hidden />
            {t.avoid}
          </h3>
          <div
            aria-hidden
            className="relative h-44 overflow-hidden rounded-md border border-border bg-surface-3 text-label text-text"
          >
            <div className="absolute inset-0 flex flex-col gap-2 p-3 pt-10">
              <div className="h-2 w-1/6 rounded-full bg-text-subtle" />
              <div className="h-2 w-1/5 rounded-full bg-text-subtle" />
              <div className="h-2 w-1/6 rounded-full bg-text-subtle" />
            </div>
            <div className={backdrop} />
            <div className="absolute inset-y-3 right-3 left-1/4 rounded-md border border-border-strong bg-surface-1" />
            <div className={backdrop} />
            <div className="absolute top-1/2 left-1/2 flex h-16 w-1/2 -translate-x-1/2 -translate-y-1/2 items-start rounded-md border border-border-strong bg-surface-1 p-2 shadow-e3">
              {t.dialog}
            </div>
            <span className={`${chip} top-2 left-2`}>{t.page}</span>
            <span className={`${chip} top-5 left-[calc(25%+0.5rem)]`}>{t.drawer}</span>
          </div>
          <p className="text-body text-text-muted">{t.avoidText}</p>
        </div>
      </div>
    </div>
  );
}
