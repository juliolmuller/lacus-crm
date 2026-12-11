'use client';

import { Ban, Check } from 'lucide-react';
import { useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';

const card = 'flex flex-col gap-4 rounded-lg border border-border bg-surface-1 p-4';

/**
 * Do/avoid demo of the single-backdrop rule (DESIGN.md, "Overlays"). The "do"
 * side is interactive; the "avoid" side is a static drawing, the page never
 * stacks two dialogs.
 */
export function OverlaysDemo(): React.JSX.Element {
  const panelId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);

  const collapse = (): void => {
    setExpanded(false);
    toggleRef.current?.focus();
  };

  const closeDialog = (): void => {
    setDialogOpen(false);
    setStep(1);
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body text-text-muted">
        No máximo uma camada com fundo escurecido por vez. Prefira, nesta ordem: expandir no lugar,
        menu ou popover, confirmação no lugar ou toast com desfazer, uma página própria e, só se não
        houver outro jeito, um único diálogo.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <div className={card}>
          <h3 className="text-section flex items-center gap-2">
            <Check className="size-5" aria-hidden />
            Faça
          </h3>
          <div className="flex flex-col gap-3">
            <Button
              ref={toggleRef}
              variant="secondary"
              size="lg"
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => setExpanded((v) => !v)}
              className="self-start"
            >
              Registrar interação
            </Button>
            <div id={panelId} hidden={!expanded} className="flex flex-col gap-3">
              <Field label="Resumo" placeholder="Ex.: Liguei e pediu retorno na sexta." />
              <div className="flex gap-2">
                <Button size="lg" onClick={collapse}>
                  Salvar
                </Button>
                <Button variant="secondary" size="lg" onClick={collapse}>
                  Cancelar
                </Button>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Button
              variant="secondary"
              size="lg"
              onClick={() => setDialogOpen(true)}
              className="self-start"
            >
              Abrir diálogo em etapas
            </Button>
            <p className="text-body text-text-muted">
              Etapas seguidas ficam na mesma camada: o conteúdo é trocado, sem abrir outro diálogo.
            </p>
          </div>
          <Dialog open={dialogOpen} onClose={closeDialog} title="Registrar interação">
            <div className="flex flex-col gap-4">
              <p className="text-label text-text-muted">Etapa {step} de 2</p>
              {step === 1 ? (
                <>
                  <Field label="Resumo" placeholder="Ex.: Liguei e pediu retorno na sexta." />
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" size="lg" onClick={closeDialog}>
                      Cancelar
                    </Button>
                    <Button size="lg" onClick={() => setStep(2)}>
                      Continuar
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-body text-text">
                    Confirmar efeitos: um lembrete de retorno será criado para a sexta.
                  </p>
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" size="lg" onClick={() => setStep(1)}>
                      Voltar
                    </Button>
                    <Button size="lg" onClick={closeDialog}>
                      Concluir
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
            Evite
          </h3>
          <div
            aria-hidden
            className="relative flex h-40 items-center justify-center overflow-hidden rounded-md border border-border bg-surface-2 text-label text-text"
          >
            <div className="absolute inset-3 flex items-start rounded-md border border-border-strong bg-surface-2 p-2">
              Drawer
            </div>
            <div className="absolute inset-0 bg-black/50" />
            <div className="relative flex h-16 w-2/3 items-start rounded-md border border-border-strong bg-surface-2 p-2">
              Diálogo
            </div>
          </div>
          <p className="text-body text-text-muted">
            Diálogo aberto sobre um drawer ou sobre outro diálogo: dois fundos escurecidos
            empilhados, e o foco e o Esc ficam confusos.
          </p>
        </div>
      </div>
    </div>
  );
}
