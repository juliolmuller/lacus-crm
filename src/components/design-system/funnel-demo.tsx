'use client';

import { DndContext } from '@dnd-kit/core';
import { SortableContext } from '@dnd-kit/sortable';

import { DealCard } from '@/components/funnel/deal-card';
import { DealTimeline } from '@/components/funnel/timeline';
import { type BoardCard } from '@/lib/services/deals';

const card = (
  i: number,
  name: string,
  value: null | string,
  score: number,
  whatsapp: null | string,
  sessionUrl: null | string,
): BoardCard => ({
  id: `demo-${i}`,
  leadId: `lead-${i}`,
  stageId: 1,
  title: name,
  leadName: name,
  niche: 'Clínicas odontológicas',
  place: 'Xaxim',
  value,
  score,
  whatsapp,
  sessionUrl,
  daysInStage: i * 3,
  // the first is overdue (red), the second has no follow-up
  nextFollowupAt: i === 0 ? '2026-01-05T12:30:00.000Z' : null,
  followupOverdue: i === 0,
  nextMessage:
    i === 0 ? { channel: 'whatsapp', url: 'https://wa.me/5541999990000?text=Ol%C3%A1!' } : null,
  status: 'open',
  snoozed: false,
  snoozedUntil: null,
});
const cards = [
  card(0, 'Clínica Exemplo Um', '1800.00', 85, '+5541999990000', 'https://claude.ai/chat/exemplo'),
  card(1, 'Estúdio Exemplo Dois', null, 55, null, null),
  {
    ...card(2, 'Oficina Exemplo Três', '900.00', 70, null, null),
    snoozed: true,
    snoozedUntil: '2027-02-15',
  },
];
const TODAY = '2026-12-01';
const stages = [
  { id: 1, name: 'A diagnosticar' },
  { id: 2, name: 'A abordar' },
  { id: 3, name: 'Abordado' },
  { id: 4, name: 'Ganho' },
  { id: 5, name: 'Perdido' },
];

/**
 * Funnel column and timeline with fictional data (nothing here touches the
 * banco).
 */
export function FunnelDemo(): React.JSX.Element {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="flex flex-col gap-2">
        <p className="text-label text-text-muted">
          Coluna com cartões (arrastar, setas ou o botão de mover, que abre o menu de etapas; o
          último cartão mostra o estado adiada)
        </p>
        <DndContext id="ds-funil">
          <SortableContext items={cards.map((c) => c.id)}>
            <ul
              className="flex flex-col gap-2 rounded-lg border border-border bg-surface-1 p-2"
              aria-label="Exemplo de coluna"
            >
              {cards.map((c) => (
                <DealCard
                  key={c.id}
                  card={c}
                  stageId={c.stageId}
                  stages={stages}
                  dragging={false}
                  onOpen={() => {}}
                  onMoveTo={() => {}}
                  today={TODAY}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-label text-text-muted">Linha do tempo unificada</p>
        <DealTimeline
          items={[
            {
              kind: 'stage',
              at: new Date('2026-11-18T15:00:00Z'),
              id: 'h1',
              from: 'A diagnosticar',
              to: 'Abordado',
              source: 'rule',
            },
            {
              kind: 'interaction',
              at: new Date('2026-11-18T14:55:00Z'),
              id: 'i1',
              row: {
                id: 'i1',
                leadId: 'l',
                dealId: 'd',
                type: 'whatsapp',
                direction: 'outbound',
                outcome: null,
                summary: 'Mensagem 1 enviada',
                body: null,
                occurredAt: new Date('2026-11-18T14:55:00Z'),
                templateId: null,
                createdBy: 'user',
                recordedAt: null,
                createdAt: new Date('2026-11-18T14:55:00Z'),
              },
            },
            {
              kind: 'interaction',
              at: new Date('2026-11-12T13:10:00Z'),
              id: 'i2',
              row: {
                id: 'i2',
                leadId: 'l',
                dealId: 'd',
                type: 'call',
                direction: 'outbound',
                outcome: 'replied',
                summary: 'Ligação de apresentação registrada depois',
                body: null,
                occurredAt: new Date('2026-11-12T13:10:00Z'),
                templateId: null,
                createdBy: 'mcp',
                recordedAt: new Date('2026-11-18T16:20:00Z'),
                createdAt: new Date('2026-11-18T16:20:00Z'),
              },
            },
          ]}
        />
      </div>
    </div>
  );
}
