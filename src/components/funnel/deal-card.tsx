'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowRightLeft, CalendarClock, MessageCircle, Send } from 'lucide-react';

import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { ScoreBadge } from '@/components/ui/badge';
import { ClaudeIcon } from '@/components/ui/claude-icon';
import { MenuButton } from '@/components/ui/menu';
import { safeUrl, whatsappUrl } from '@/lib/leads/links';
import { type BoardCard } from '@/lib/services/deals';
import { cn } from '@/lib/utils';

// 32 visual px; the touch area reaches 44 px through a pseudo-element.
const ICON_CONTROL =
  "relative grid size-8 place-items-center rounded-md text-text-muted before:absolute before:-inset-1.5 before:content-[''] hover:bg-surface-3 hover:text-text";

export interface StageOption {
  id: number;
  name: string;
}

/**
 * Visual only: serves both the column card and the DragOverlay.
 */
export function CardBody({ card, today }: { card: BoardCard; today: string }): React.JSX.Element {
  const m = useMessages();
  const format = useFormat();

  return (
    <>
      <p className="truncate text-body font-medium">{card.leadName}</p>
      <p className="truncate text-label text-text-muted">
        {card.niche} · {card.place}
      </p>
      {card.snoozed && card.snoozedUntil && (
        <p className="flex items-center gap-1 text-label font-medium text-snoozed-text">
          <CalendarClock className="size-3.5 shrink-0 text-snoozed" aria-hidden />
          {m.funnel.card.snoozedUntil(format.resumeDate(card.snoozedUntil, today))}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="tabular text-body">{format.money(card.value)}</span>
        <ScoreBadge score={card.score} />
      </div>
      <p className="text-label text-text-muted">
        {card.nextFollowupAt ? (
          <span className={cn(card.followupOverdue && 'font-semibold text-danger-text')}>
            {m.funnel.card.followup(format.dateTime(new Date(card.nextFollowupAt)))}
          </span>
        ) : (
          m.funnel.card.followup('—')
        )}{' '}
        · {m.funnel.card.daysInStage(card.daysInStage)}
      </p>
    </>
  );
}

interface Props {
  card: BoardCard;
  dragging: boolean; // some card is being dragged
  onMoveTo: (id: string, stageId: number) => void;
  onOpen: (id: string) => void;
  stageId: number; // the column the card is in now (the server data may be stale)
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
  const m = useMessages();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    attributes: { roleDescription: m.funnel.drag.role },
  });
  const wa = whatsappUrl(card.whatsapp);
  const session = safeUrl(card.sessionUrl);
  const sendLabel =
    card.nextMessage?.channel === 'whatsapp'
      ? m.funnel.card.sendByWhatsapp(card.leadName)
      : m.funnel.card.sendByEmail(card.leadName);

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
      {/* The body is the draggable (mouse, touch and keyboard); the controls stay outside it, without nesting focus. */}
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
        {/* Group of the card shortcuts (WhatsApp and the Claude session link). */}
        <div className="flex items-center gap-1">
          {wa ? (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={m.funnel.card.whatsapp(card.leadName)}
              title={m.funnel.card.whatsapp(card.leadName)}
              className={ICON_CONTROL}
            >
              <MessageCircle className="size-4" aria-hidden />
            </a>
          ) : null}
          {card.nextMessage ? (
            <a
              href={card.nextMessage.url}
              {...(card.nextMessage.channel === 'whatsapp'
                ? { target: '_blank', rel: 'noopener noreferrer' }
                : {})}
              aria-label={sendLabel}
              title={sendLabel}
              className={ICON_CONTROL}
            >
              <Send className="size-4" aria-hidden />
            </a>
          ) : null}
          {session ? (
            <a
              href={session}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={m.funnel.card.session(card.leadName)}
              title={m.funnel.card.session(card.leadName)}
              className={ICON_CONTROL}
            >
              <ClaudeIcon />
            </a>
          ) : null}
        </div>
        <MenuButton
          label={m.funnel.card.moveLead(card.leadName)}
          title={m.funnel.card.move}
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
