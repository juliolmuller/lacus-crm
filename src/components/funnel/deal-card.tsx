'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowRightLeft, CalendarClock, MessageCircle } from 'lucide-react';

import { ScoreBadge } from '@/components/ui/badge';
import { ClaudeIcon } from '@/components/ui/claude-icon';
import { MenuButton } from '@/components/ui/menu';
import { formatMoney, formatResumeDate, formatWhen } from '@/lib/format';
import { safeUrl, whatsappUrl } from '@/lib/leads/links';
import { type BoardCard } from '@/lib/services/deals';
import { cn } from '@/lib/utils';

// 32 px visuais; a área de toque chega a 44 px por um pseudo-elemento.
const ICON_CONTROL =
  "relative grid size-8 place-items-center rounded-md text-text-muted before:absolute before:-inset-1.5 before:content-[''] hover:bg-surface-3 hover:text-text";

export interface StageOption {
  id: number;
  name: string;
}

/**
 * Só o visual: serve ao cartão da coluna e ao DragOverlay.
 */
export function CardBody({ card, today }: { card: BoardCard; today: string }): React.JSX.Element {
  return (
    <>
      <p className="truncate text-body font-medium">{card.leadName}</p>
      <p className="truncate text-label text-text-muted">
        {card.niche} · {card.place}
      </p>
      {card.snoozed && card.snoozedUntil && (
        <p className="flex items-center gap-1 text-label font-medium text-snoozed-text">
          <CalendarClock className="size-3.5 shrink-0 text-snoozed" aria-hidden />
          Adiada até {formatResumeDate(card.snoozedUntil, today)}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="tabular text-body">{formatMoney(card.value)}</span>
        <ScoreBadge score={card.score} />
      </div>
      <p className="text-label text-text-muted">
        {card.nextFollowupAt ? (
          <span className={cn(card.followupOverdue && 'font-semibold text-danger-text')}>
            Follow-up: {formatWhen(new Date(card.nextFollowupAt))}
          </span>
        ) : (
          'Follow-up: —'
        )}{' '}
        · {card.daysInStage} {card.daysInStage === 1 ? 'dia' : 'dias'} na etapa
      </p>
    </>
  );
}

interface Props {
  card: BoardCard;
  dragging: boolean; // algum cartão está sendo arrastado
  onMoveTo: (id: string, stageId: number) => void;
  onOpen: (id: string) => void;
  stageId: number; // a coluna em que o cartão está agora (o dado do servidor pode estar atrasado)
  stages: StageOption[];
  today: string; // São Paulo date (YYYY-MM-DD) from the server
}

export function DealCard({
  card,
  stageId,
  stages,
  dragging,
  onOpen,
  onMoveTo,
  today,
}: Props): React.JSX.Element {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    attributes: { roleDescription: 'cartão do funil' },
  });
  const wa = whatsappUrl(card.whatsapp);
  const session = safeUrl(card.sessionUrl);

  return (
    <li
      ref={setNodeRef}
      data-deal-id={card.id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'rounded-md border bg-surface-2 shadow-e1',
        card.snoozed ? 'border-dashed border-snoozed' : 'border-border',
        isDragging && 'opacity-40',
      )}
    >
      {/* O corpo é o arrastável (mouse, toque e teclado); os controles ficam fora dele, sem aninhar foco. */}
      {/* eslint-disable-next-line jsx-a11y-x/no-static-element-interactions -- dnd-kit `attributes` give it role="button" and tabIndex */}
      <div
        {...attributes}
        {...listeners}
        data-card-body
        className="flex cursor-grab flex-col gap-1.5 rounded-t-md p-3 outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
        onClick={() => onOpen(card.id)}
        onKeyDown={(e) => {
          listeners?.onKeyDown?.(e);

          if (e.key === 'Enter' && !dragging) onOpen(card.id);
        }}
      >
        <CardBody card={card} today={today} />
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border px-2 py-1.5">
        {/* Grupo dos atalhos do cartão (WhatsApp e o link da sessão do Claude). */}
        <div className="flex items-center gap-1">
          {wa ? (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`WhatsApp de ${card.leadName}`}
              title={`WhatsApp de ${card.leadName}`}
              className={ICON_CONTROL}
            >
              <MessageCircle className="size-4" aria-hidden />
            </a>
          ) : null}
          {session ? (
            <a
              href={session}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Sessão do Claude de ${card.leadName}`}
              title={`Sessão do Claude de ${card.leadName}`}
              className={ICON_CONTROL}
            >
              <ClaudeIcon />
            </a>
          ) : null}
        </div>
        <MenuButton
          label={`Mover ${card.leadName} para…`}
          title="Mover para…"
          icon={<ArrowRightLeft className="size-4" aria-hidden />}
          className={ICON_CONTROL}
          items={stages
            .filter((s) => s.id !== stageId)
            .map((s) => ({
              id: String(s.id),
              label: s.name,
              onSelect: () => onMoveTo(card.id, s.id),
            }))}
        />
      </div>
    </li>
  );
}
