import { type Active, type DragEndEvent, type Over } from '@dnd-kit/core';
import { describe, expect, it } from 'vitest';

import { sortableAccessibility } from '@/components/ui/sortable-accessibility';
import { catalogs } from '@/lib/i18n/messages';

const items = [
  { id: 7, name: 'Contacted' },
  { id: 9, name: 'Proposal' },
];
const drag = (from: number, to?: number): DragEndEvent => ({
  active: { id: from } as Active,
  over: to === undefined ? null : ({ id: to } as Over),
  activatorEvent: new Event('keydown'),
  collisions: null,
  delta: { x: 0, y: 0 },
});

describe('sortableAccessibility', () => {
  it('says the name and the position of the item, never its id', () => {
    const { announcements } = sortableAccessibility(catalogs.en.common.sortable, items);

    expect(announcements!.onDragStart(drag(7))).toBe('Picked up Contacted, position 1 of 2.');
    expect(announcements!.onDragOver(drag(7, 9))).toBe('Contacted is over position 2 of 2.');
    expect(announcements!.onDragEnd(drag(7, 9))).toBe('Contacted dropped at position 2 of 2.');
    expect(announcements!.onDragCancel(drag(7))).toBe(
      'Move canceled. Contacted went back to its place.',
    );
  });

  it('speaks the language of the interface', () => {
    const { announcements } = sortableAccessibility(catalogs['pt-BR'].common.sortable, items);

    expect(announcements!.onDragEnd(drag(7))).toBe(
      'Movimento cancelado. Contacted voltou ao lugar.',
    );
  });
});
