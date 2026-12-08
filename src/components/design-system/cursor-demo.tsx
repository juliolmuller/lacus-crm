'use client';

import { GripVertical, MoreHorizontal, Pencil } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { MenuButton } from '@/components/ui/menu';

const items = ['Editar', 'Arquivar'].map((label) => ({
  id: label,
  label,
  onSelect: (): void => {},
}));

/**
 * Cursor states of the interactive controls (#124), with a click counter that
 * proves disabled and loading buttons do not fire.
 */
export function CursorDemo(): React.JSX.Element {
  const [clicks, setClicks] = useState(0);
  const inc = (): void => setClicks((n) => n + 1);

  return (
    <div
      data-testid="cursor-demo"
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface-1 p-4"
    >
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={inc}>Ativo</Button>
        <Button disabled onClick={inc}>
          Desabilitado
        </Button>
        <Button loading onClick={inc}>
          Salvando
        </Button>
        <Button
          variant="ghost"
          size="lg"
          className="w-11 px-0"
          aria-label="Editar exemplo"
          title="Editar exemplo"
          onClick={inc}
        >
          <Pencil className="size-4" aria-hidden />
        </Button>
        <MenuButton
          label="Ações do exemplo"
          title="Ações do exemplo"
          icon={<MoreHorizontal className="size-4" aria-hidden />}
          className="grid size-11 place-items-center rounded-md border border-border-strong bg-surface-3 text-text hover:bg-surface-2"
          items={items}
        />
        <span
          role="button"
          tabIndex={0}
          aria-label="Arrastar exemplo"
          className="grid size-11 cursor-grab place-items-center rounded-md border border-border-strong text-text-muted"
        >
          <GripVertical className="size-4" aria-hidden />
        </span>
      </div>
      <details>
        <summary className="flex min-h-11 items-center text-body">Ver detalhes</summary>
        <p className="text-label text-text-muted">Conteúdo de exemplo.</p>
      </details>
      <label className="flex min-h-11 items-center gap-3 text-body">
        <input type="checkbox" className="size-4" />
        Lembrar escolha
      </label>
      <label className="flex min-h-11 items-center gap-3 text-body">
        <input type="checkbox" className="size-4" disabled />
        Opção indisponível
      </label>
      <p aria-live="polite" className="text-body">
        Cliques: {clicks}
      </p>
      <p className="text-label text-text-muted">
        Ponteiro em controles ativos, proibido em desabilitados, mão de arrastar nas alças.
      </p>
    </div>
  );
}
