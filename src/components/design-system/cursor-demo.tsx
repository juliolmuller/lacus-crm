'use client';

import { GripVertical, MoreHorizontal, Pencil } from 'lucide-react';
import { useState } from 'react';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { MenuButton } from '@/components/ui/menu';

/**
 * Cursor states of the interactive controls (#124), with a click counter that
 * proves disabled and loading buttons do not fire.
 */
export function CursorDemo(): React.JSX.Element {
  const t = useMessages().designSystem.cursor;
  const { disabled, saving } = useMessages().designSystem;
  const items = [t.edit, t.archive].map((label) => ({
    id: label,
    label,
    onSelect: (): void => {},
  }));
  const [clicks, setClicks] = useState(0);
  const inc = (): void => setClicks((n) => n + 1);

  return (
    <div
      data-testid="cursor-demo"
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface-1 p-4"
    >
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={inc}>{t.active}</Button>
        <Button disabled onClick={inc}>
          {disabled}
        </Button>
        <Button loading onClick={inc}>
          {saving}
        </Button>
        <Button
          variant="ghost"
          size="lg"
          className="w-11 px-0"
          aria-label={t.editSample}
          title={t.editSample}
          onClick={inc}
        >
          <Pencil className="size-4" aria-hidden />
        </Button>
        <MenuButton
          label={t.sampleActions}
          title={t.sampleActions}
          icon={<MoreHorizontal className="size-4" aria-hidden />}
          className="grid size-11 place-items-center rounded-md border border-border-strong bg-surface-3 text-text hover:bg-surface-2"
          items={items}
        />
        <span
          role="button"
          tabIndex={0}
          aria-label={t.dragSample}
          className="grid size-11 cursor-grab place-items-center rounded-md border border-border-strong text-text-muted"
        >
          <GripVertical className="size-4" aria-hidden />
        </span>
      </div>
      <details>
        <summary className="flex min-h-11 items-center text-body">{t.details}</summary>
        <p className="text-label text-text-muted">{t.content}</p>
      </details>
      <label className="flex min-h-11 items-center gap-3 text-body">
        <input type="checkbox" className="size-4" />
        {t.remember}
      </label>
      <label className="flex min-h-11 items-center gap-3 text-body">
        <input type="checkbox" className="size-4" disabled />
        {t.unavailable}
      </label>
      <p aria-live="polite" className="text-body">
        {t.clicks(clicks)}
      </p>
      <p className="text-label text-text-muted">{t.legend}</p>
    </div>
  );
}
