'use client';

import { MoreHorizontal } from 'lucide-react';

import { MenuButton } from '@/components/ui/menu';

const items = ['Editar', 'Duplicar', 'Arquivar'].map((label) => ({
  id: label,
  label,
  onSelect: (): void => {},
}));

/**
 * Standalone `MenuButton`, with fictional actions (functions cannot cross from
 * a Server Component, hence the demo is a Client Component).
 */
export function MenuDemo(): React.JSX.Element {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-surface-1 p-4">
      <MenuButton
        label="Mais ações"
        title="Mais ações"
        icon={<MoreHorizontal className="size-4" aria-hidden />}
        className="grid size-11 place-items-center rounded-md border border-border-strong bg-surface-3 text-text hover:bg-surface-2"
        items={items}
      />
      <p className="text-label text-text-muted">
        Botão de ícone que abre um menu (Enter, Espaço ou setas; Esc fecha)
      </p>
    </div>
  );
}
