'use client';

import { MoreHorizontal } from 'lucide-react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { MenuButton } from '@/components/ui/menu';

/**
 * Standalone `MenuButton`, with fictional actions (functions cannot cross from
 * a Server Component, hence the demo is a Client Component).
 */
export function MenuDemo(): React.JSX.Element {
  const t = useMessages().designSystem.menu;
  const items = [t.edit, t.duplicate, t.archive].map((label) => ({
    id: label,
    label,
    onSelect: (): void => {},
  }));

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-surface-1 p-4">
      <MenuButton
        label={t.more}
        title={t.more}
        icon={<MoreHorizontal className="size-4" aria-hidden />}
        className="grid size-11 place-items-center rounded-md border border-border-strong bg-surface-3 text-text hover:bg-surface-2"
        items={items}
      />
      <p className="text-label text-text-muted">{t.legend}</p>
    </div>
  );
}
