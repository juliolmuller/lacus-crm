'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { MessageCircle } from 'lucide-react';

import { ScoreBadge } from '@/components/ui/badge';
import { ClaudeIcon } from '@/components/ui/claude-icon';
import { formatMoney, formatWhen } from '@/lib/format';
import { safeUrl, whatsappUrl } from '@/lib/leads/links';
import { type BoardCard } from '@/lib/services/deals';
import { cn } from '@/lib/utils';

const footerLink =
  'grid size-11 place-items-center rounded-md text-text-muted outline-offset-2 hover:bg-surface-3 hover:text-text focus-visible:outline-2 focus-visible:outline-primary';

export interface StageOption {
  id: number;
  name: string;
}

/**
 * Só o visual: serve ao cartão da coluna e ao DragOverlay.
 */
export function CardBody({ card }: { card: BoardCard }): React.JSX.Element {
  return (
    <>
      <p className="truncate text-body font-medium">{card.leadName}</p>
      <p className="truncate text-label text-text-muted">
        {card.niche} · {card.place}
      </p>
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
  stages: StageOption[];
}

export function DealCard({ card, stages, dragging, onOpen, onMoveTo }: Props): React.JSX.Element {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    attributes: { roleDescription: 'cartão do funil' },
  });
  const wa = whatsappUrl(card.whatsapp);
  const session = safeUrl(card.sessionUrl);

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'rounded-md border border-border bg-surface-2 shadow-e1',
        isDragging && 'opacity-40',
      )}
    >
      {/* O corpo é o arrastável (mouse, toque e teclado); os controles ficam fora dele, sem aninhar foco. */}
      {/* eslint-disable-next-line jsx-a11y-x/no-static-element-interactions -- dnd-kit `attributes` give it role="button" and tabIndex */}
      <div
        {...attributes}
        {...listeners}
        className="flex cursor-grab flex-col gap-1.5 rounded-t-md p-3 outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
        onClick={() => onOpen(card.id)}
        onKeyDown={(e) => {
          listeners?.onKeyDown?.(e);

          if (e.key === 'Enter' && !dragging) onOpen(card.id);
        }}
      >
        <CardBody card={card} />
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border px-2 py-1.5">
        <div className="flex items-center gap-1">
          {wa ? (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`WhatsApp de ${card.leadName}`}
              title={`WhatsApp de ${card.leadName}`}
              className={footerLink}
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
              className={footerLink}
            >
              <ClaudeIcon />
            </a>
          ) : null}
        </div>
        <select
          aria-label={`Mover ${card.leadName} para…`}
          value=""
          onChange={(e) => onMoveTo(card.id, Number(e.target.value))}
          className="h-11 max-w-40 rounded-md border border-border-strong bg-surface-3 px-2 text-label text-text"
        >
          <option value="" disabled>
            Mover para…
          </option>
          {stages
            .filter((s) => s.id !== card.stageId)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      </div>
    </li>
  );
}
