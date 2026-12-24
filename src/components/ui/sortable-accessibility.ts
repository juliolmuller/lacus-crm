import { type DndContextProps, type UniqueIdentifier } from '@dnd-kit/core';

import { type Messages } from '@/lib/i18n/messages';

/**
 * Screen-reader text of a sortable list, in the interface language (dnd-kit's
 * own is English and says the raw ids).
 */
export function sortableAccessibility(
  t: Messages['common']['sortable'],
  items: ReadonlyArray<{ id: UniqueIdentifier; name: string }>,
): NonNullable<DndContextProps['accessibility']> {
  const name = (id: UniqueIdentifier): string => items.find((i) => i.id === id)?.name ?? '';
  const at = (id: UniqueIdentifier): number => items.findIndex((i) => i.id === id) + 1;

  return {
    screenReaderInstructions: { draggable: t.instructions },
    announcements: {
      onDragStart: ({ active }) => t.start(name(active.id), at(active.id), items.length),
      onDragOver: ({ active, over }) =>
        over ? t.over(name(active.id), at(over.id), items.length) : undefined,
      onDragEnd: ({ active, over }) =>
        over ? t.dropped(name(active.id), at(over.id), items.length) : t.canceled(name(active.id)),
      onDragCancel: ({ active }) => t.canceled(name(active.id)),
    },
  };
}
