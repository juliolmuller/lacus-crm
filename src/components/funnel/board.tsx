'use client';

import {
  type Announcements,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  type UniqueIdentifier,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Handshake } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { applyStageLeadStatusAction, moveDealAction } from '@/app/(app)/funnel/actions';
import { EmptyState } from '@/components/ui/empty-state';
import { formatMoney } from '@/lib/format';
import { useRefreshOnFocus } from '@/lib/hooks/use-refresh-on-focus';
import { type BoardCard, type BoardStage } from '@/lib/services/deals';
import { cn } from '@/lib/utils';

import { CloseDialogs, type Closing } from './close-dialogs';
import { CardBody, DealCard } from './deal-card';
import { useStageLeadStatusConfirm } from './stage-status-dialog';

type Stage = Pick<BoardStage, 'color' | 'count' | 'id' | 'isLost' | 'isWon' | 'name' | 'total'>;
type Cols = Record<string, string[]>;

type Part = 'body' | 'move';

// focus to give back to a card that just changed column (and remounted)
interface PendingFocus {
  col: string;
  id: string;
  part: Part;
  since: BoardCard[];
}

const colId = (stageId: number): string => `col-${stageId}`;
const stageOf = (id: string): number => Number(id.slice(4));
// static classes: Tailwind only generates what appears literally
const dot: Record<string, string> = {
  'stage-1': 'bg-stage-1',
  'stage-2': 'bg-stage-2',
  'stage-3': 'bg-stage-3',
  'stage-4': 'bg-stage-4',
  'stage-5': 'bg-stage-5',
  'stage-6': 'bg-stage-6',
  'stage-won': 'bg-stage-won',
  'stage-lost': 'bg-stage-lost',
};

const group = (stages: Stage[], cards: BoardCard[]): Cols =>
  Object.fromEntries(
    stages.map((s) => [colId(s.id), cards.filter((c) => c.stageId === s.id).map((c) => c.id)]),
  );

/**
 * Takes the card out of where it is and puts it in `to`, after `prevId` (or
 * before `nextId`, or at the end).
 */
function place(
  cols: Cols,
  id: string,
  to: string,
  prevId: null | string,
  nextId: null | string,
): Cols {
  const next: Cols = Object.fromEntries(
    Object.entries(cols).map(([k, v]) => [k, v.filter((x) => x !== id)]),
  );
  const list = next[to] ?? [];
  const at =
    prevId && list.includes(prevId)
      ? list.indexOf(prevId) + 1
      : nextId && list.includes(nextId)
        ? list.indexOf(nextId)
        : list.length;

  next[to] = [...list.slice(0, at), id, ...list.slice(at)];

  return next;
}

const dealSelector = (id: string): string => `[data-deal-id="${CSS.escape(id)}"]`;
// the card parts that get the focus back ("Mover para…" is the card's only aria-haspopup)
const PART_SELECTOR: Record<Part, string> = {
  body: '[data-card-body]',
  move: '[aria-haspopup="menu"]',
};

/**
 * Which part of the card has the focus now: the "Mover para…" button or the
 * body.
 */
function focusedPart(id: string): null | Part {
  const a = document.activeElement;

  if (!a || a.closest(dealSelector(id)) === null) return null;

  if (a.matches(PART_SELECTOR.move)) return 'move';

  if (a.matches(PART_SELECTOR.body)) return 'body';

  return null;
}

const focusIsFree = (): boolean =>
  !document.activeElement || document.activeElement === document.body;

const collision: CollisionDetection = (args) => {
  const p = pointerWithin(args);

  return p.length ? p : rectIntersection(args);
};

function Column({
  stage,
  ids,
  cards,
  stages,
  dragging,
  onOpen,
  onMoveTo,
  today,
}: {
  cards: Map<string, BoardCard>;
  dragging: boolean;
  ids: string[];
  onMoveTo: (id: string, stageId: number) => void;
  onOpen: (id: string) => void;
  stage: Stage;
  stages: Array<{ id: number; name: string }>;
  today: string;
}): React.JSX.Element {
  const { setNodeRef, isOver } = useDroppable({ id: colId(stage.id) });
  const closed = stage.isWon || stage.isLost;

  return (
    <section
      id={colId(stage.id)}
      aria-label={`${stage.name}, ${stage.count} negociações`}
      tabIndex={-1} // focus target when the card is not in the list (see the pending focus on the board)
      className={cn(
        'flex w-[85vw] shrink-0 snap-center flex-col rounded-lg border border-border bg-surface-1 outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary md:w-72',
        isOver && 'border-primary',
      )}
    >
      <header className="flex flex-col gap-0.5 border-b border-border p-3">
        <h2 className="flex items-center gap-2 text-section">
          <span
            aria-hidden
            className={cn('size-2.5 rounded-full', dot[stage.color] ?? 'bg-stage-1')}
          />
          <span className="truncate">{stage.name}</span>
          <span className="ml-auto rounded-full bg-surface-3 px-2 text-label text-text-muted">
            {stage.count}
          </span>
        </h2>
        <p className="tabular text-label text-text-muted">{formatMoney(stage.total)}</p>
      </header>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul
          ref={setNodeRef}
          aria-label={`Cartões de ${stage.name}`}
          className="flex max-h-[calc(100dvh-17rem)] min-h-24 flex-col gap-2 overflow-y-auto p-2"
        >
          {ids
            .filter((id) => cards.has(id)) // another card may have disappeared from the server during a move
            .map((id) => (
              <DealCard
                key={id}
                card={cards.get(id)!}
                stageId={stage.id}
                stages={stages}
                dragging={dragging}
                onOpen={onOpen}
                onMoveTo={onMoveTo}
                today={today}
              />
            ))}
          {!ids.length && (
            <li className="grid flex-1 place-items-center p-4 text-center text-label text-text-muted">
              {closed ? 'Solte aqui para encerrar' : 'Nenhuma negociação'}
            </li>
          )}
        </ul>
      </SortableContext>
      {closed && stage.count > ids.length && (
        <p className="border-t border-border p-2 text-center text-label text-text-muted">
          Mostrando as {ids.length} mais recentes de {stage.count}
        </p>
      )}
    </section>
  );
}

export function FunnelBoard({
  stages,
  cards,
  snoozedCount,
  today,
}: {
  cards: BoardCard[];
  snoozedCount: number;
  stages: Stage[];
  today: string;
}): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { ask, dialog: statusDialog, open: statusOpen } = useStageLeadStatusConfirm();
  const byId = new Map(cards.map((c) => [c.id, c]));
  const stageById = new Map(stages.map((s) => [colId(s.id), s]));
  const [cols, setCols] = useState<Cols>(() => group(stages, cards));
  const [source, setSource] = useState(cards);
  const [saving, setSaving] = useState(0); // moves still on their way to the server

  if (cards !== source) {
    // new server data (after router.refresh): the truth goes back to the database. With a
    // move in progress it predates the move and would undo it on screen; persist() ends
    // with a refresh that brings the right state.
    setSource(cards);

    if (!saving) setCols(group(stages, cards));
  }

  const [active, setActive] = useState<null | string>(null);
  const [closing, setClosing] = useState<Closing | null>(null);
  const [current, setCurrent] = useState(0);

  useRefreshOnFocus({
    busy: active !== null || saving > 0 || closing !== null || statusOpen,
  });

  const snapshotRef = useRef<Cols>(cols);
  const lastDragRef = useRef(0);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const colsRef = useRef(cols);
  const pendingFocusRef = useRef<null | PendingFocus>(null);
  const closeOriginRef = useRef<{ from: string; id: string; part: Part; to: string } | null>(null);

  useEffect(() => {
    colsRef.current = cols;
  });

  /**
   * Changing column remounts the <li>, and the focus falls on the body. After
   * each commit it tries to give it back to the card (or, if it is not in the
   * column after new data, to the column itself). It only acts when the focus
   * is on the body or on the card itself: whoever went somewhere else is not
   * pulled back.
   */
  useEffect(() => {
    const p = pendingFocusRef.current;

    if (!p) return;

    if (!focusIsFree() && focusedPart(p.id) === null) {
      pendingFocusRef.current = null;

      return;
    }

    const section = document.getElementById(p.col);
    const li = section?.querySelector<HTMLElement>(dealSelector(p.id));

    if (li) {
      li.querySelector<HTMLElement>(PART_SELECTOR[p.part])?.focus();
      pendingFocusRef.current = null;
    } else if (cards !== p.since) {
      section?.focus();
      pendingFocusRef.current = null;
    }
  });

  const refocus = (id: string, part: Part, col: string): void => {
    pendingFocusRef.current = { id, part, col, since: cards };
  };

  /**
   * ← → go straight to the neighboring column (the dnd-kit default picks the
   * coluna primeiro); ↑ ↓ reordenam.
   */
  const coordinateGetter: KeyboardCoordinateGetter = (event, args) => {
    if (event.code !== 'ArrowLeft' && event.code !== 'ArrowRight')
      return sortableKeyboardCoordinates(event, args);

    event.preventDefault();

    const keys = stages.map((s) => colId(s.id));
    const from = Object.keys(colsRef.current).find((k) =>
      colsRef.current[k]!.includes(String(args.active)),
    );
    const to = keys[keys.indexOf(from ?? '') + (event.code === 'ArrowLeft' ? -1 : 1)];
    const rect = to ? args.context.droppableRects.get(to) : undefined;

    return rect ? { x: rect.left + 8, y: rect.top + 8 } : undefined;
  };

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  );

  const containerOf = (c: Cols, id: UniqueIdentifier): string | undefined =>
    String(id) in c ? String(id) : Object.keys(c).find((k) => c[k]!.includes(String(id)));
  const nameOf = (id: UniqueIdentifier): string => byId.get(String(id))?.leadName ?? 'cartão';
  const where = (id: UniqueIdentifier): string => {
    const k = containerOf(cols, id);

    if (!k) return 'fora das colunas';

    const idx = String(id) in cols ? cols[k]!.length + 1 : cols[k]!.indexOf(String(id)) + 1;

    return `coluna ${stageById.get(k)?.name}, posição ${idx} de ${cols[k]!.length}`;
  };
  const announcements: Announcements = {
    onDragStart: ({ active: a }) => `Pegou o cartão ${nameOf(a.id)}, na ${where(a.id)}.`,
    onDragOver: ({ active: a, over }) =>
      over ? `Cartão ${nameOf(a.id)} sobre a ${where(over.id)}.` : undefined,
    onDragEnd: ({ active: a, over }) =>
      over
        ? `Cartão ${nameOf(a.id)} solto na ${where(a.id)}.`
        : `Cartão ${nameOf(a.id)} solto fora das colunas.`,
    onDragCancel: ({ active: a }) =>
      `Movimento cancelado. O cartão ${nameOf(a.id)} voltou ao lugar.`,
  };

  const open = (id: string): void => {
    if (Date.now() - lastDragRef.current > 250) {
      const q = new URLSearchParams(searchParams);

      q.delete('deal'); // a legacy param must never leak into the deal URL
      router.push(q.size ? `/funnel/${id}?${q}` : `/funnel/${id}`);
    }
  };

  /**
   * Saves the card position in `cols`; an error (or a dropped network) puts the
   * board back in the previous state.
   */
  async function persist(
    id: string,
    next: Cols,
    rollback: Cols,
    undo?: { nextId: null | string; prevId: null | string; to: string },
    part?: Part,
  ): Promise<undefined> {
    const to = containerOf(next, id)!;
    const list = next[to]!;
    const i = list.indexOf(id);

    setSaving((n) => n + 1);

    const r = await moveDealAction({
      dealId: id,
      stageId: stageOf(to),
      prevId: list[i - 1] ?? null,
      nextId: list[i + 1] ?? null,
    }).catch(() => ({ ok: false as const, error: 'Sem conexão. A negociação voltou ao lugar.' }));

    setSaving((n) => n - 1);

    if (!r.ok) {
      // the card has already remounted once, so the focus may be on the body: in that case `part` applies
      const back = focusedPart(id) ?? (focusIsFree() ? part : undefined);
      const at = containerOf(rollback, id);

      if (back && at) refocus(id, back, at);

      setCols(rollback);

      toast.error(r.error);

      return;
    }

    if (r.leadStatus) {
      // the dialog is modal and makes the page inert: "Desfazer" only shows up after the response
      const decision = await ask({
        change: r.leadStatus,
        stageName: stageById.get(to)?.name ?? '',
      });

      if (decision.apply || decision.remember) {
        const s = await applyStageLeadStatusAction({
          dealId: id,
          stageId: stageOf(to),
          decision,
        }).catch(() => ({ ok: false as const, error: 'Sem conexão. O status do lead não mudou.' }));

        if (!s.ok) toast.error(s.error);
      }
    }

    if (undo)
      toast(`${nameOf(id)}: movida para ${stageById.get(to)?.name}`, {
        duration: 8000,
        action: {
          label: 'Desfazer',
          onClick: () => {
            const back = place(next, id, undo.to, undo.prevId, undo.nextId);
            const had = focusedPart(id); // with the focus on the toast, nothing moves

            if (had) refocus(id, had, undo.to);

            setCols(back);
            persist(id, back, next, undefined, had ?? undefined);
          },
        },
      });

    router.refresh();
  }

  /**
   * "Mover para…" menu: goes to the end of the chosen stage.
   */
  const moveTo = (id: string, stageId: number): void => {
    const to = colId(stageId);
    const target = stageById.get(to);

    if (!target) return;

    const from = containerOf(cols, id)!;
    const part = focusedPart(id) ?? 'move';

    if (target.isWon || target.isLost) {
      closeOriginRef.current = { id, part, from, to };

      return setClosing(closeFor(id, target));
    }

    const o = cols[from]!.indexOf(id);
    const list = cols[to]!;
    const next = place(cols, id, to, list.at(-1) ?? null, null);

    refocus(id, part, to);
    setCols(next);
    persist(
      id,
      next,
      cols,
      { to: from, prevId: cols[from]![o - 1] ?? null, nextId: cols[from]![o + 1] ?? null },
      part,
    );
  };

  const closeFor = (id: string, target: Stage): Closing => ({
    dealId: id,
    title: byId.get(id)?.leadName ?? '',
    kind: target.isWon ? 'won' : 'lost',
    value: byId.get(id)?.value ?? null,
  });

  const onDragStart = (e: DragStartEvent): void => {
    snapshotRef.current = cols;
    setActive(String(e.active.id));
  };

  const onDragOver = ({ active: a, over }: DragOverEvent): void => {
    if (!over) return;

    const from = containerOf(cols, a.id);
    const to = containerOf(cols, over.id);

    if (!from || !to || from === to || stageById.get(to)?.isWon || stageById.get(to)?.isLost)
      return;

    const below =
      a.rect.current.translated && a.rect.current.translated.top > over.rect.top + over.rect.height;

    setCols((prev) => {
      const items = prev[to]!;
      const overIndex = items.indexOf(String(over.id));
      const at = overIndex >= 0 ? overIndex + (below ? 1 : 0) : items.length;

      return {
        ...prev,
        [from]: prev[from]!.filter((x) => x !== String(a.id)),
        [to]: [...items.slice(0, at), String(a.id), ...items.slice(at)],
      };
    });
  };

  const onDragEnd = ({ active: a, over }: DragEndEvent): void => {
    lastDragRef.current = Date.now();
    setActive(null);

    const id = String(a.id);
    const start = snapshotRef.current;

    if (!over) return setCols(start);

    const to = containerOf(cols, over.id);
    const target = to ? stageById.get(to) : undefined;

    if (target?.isWon || target?.isLost) {
      setCols(start); // the card only changes place after the dialog
      closeOriginRef.current = { id, part: 'body', from: containerOf(start, id) ?? '', to: to! };

      return setClosing(closeFor(id, target));
    }

    const at = containerOf(cols, id);

    if (!at) return setCols(start);

    let next = cols;

    if (at === to && String(over.id) !== id && !(String(over.id) in cols)) {
      const list = cols[at]!;

      next = { ...cols, [at]: arrayMove(list, list.indexOf(id), list.indexOf(String(over.id))) };
    }

    setCols(next);

    const from = containerOf(start, id)!;
    const was = start[from]!.indexOf(id);
    const moved = from !== at;

    if (!moved && next[at]!.indexOf(id) === was) return; // soltou onde estava

    persist(
      id,
      next,
      start,
      moved
        ? { to: from, prevId: start[from]![was - 1] ?? null, nextId: start[from]![was + 1] ?? null }
        : undefined,
      'body',
    );
  };

  const onScroll = (): void => {
    const el = scrollerRef.current;

    if (el) setCurrent(Math.round(el.scrollLeft / (el.scrollWidth / stages.length)));
  };
  const goTo = (i: number): undefined | void =>
    document
      .getElementById(colId(stages[i]!.id))
      ?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });

  const activeCard = active ? byId.get(active) : null;
  const total = cards.length;

  if (!stages.length || (!total && !snoozedCount && stages.every((s) => !s.count)))
    return (
      <EmptyState icon={Handshake} title="Nenhuma negociação ainda">
        Abra um lead em Leads e use “Criar negociação” para começar o funil.
      </EmptyState>
    );

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <nav aria-label="Etapas" className="flex gap-2 overflow-x-auto pb-1 md:hidden">
        {stages.map((s, i) => (
          <button
            key={s.id}
            type="button"
            aria-current={i === current ? 'true' : undefined}
            onClick={() => goTo(i)}
            className={cn(
              'flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-label',
              i === current
                ? 'border-primary bg-primary/15 text-text'
                : 'border-border bg-surface-1 text-text-muted',
            )}
          >
            {s.name}
            <span className="tabular">{s.count}</span>
          </button>
        ))}
      </nav>
      <DndContext
        id="funil"
        sensors={sensors}
        collisionDetection={collision}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable:
              'Para mover o cartão, pressione espaço. Use as setas para mudar de posição ou de coluna, espaço para soltar e Esc para cancelar. Enter abre os detalhes.',
          },
        }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          lastDragRef.current = Date.now();
          setActive(null);
          setCols(snapshotRef.current);
        }}
      >
        <div
          ref={scrollerRef}
          onScroll={onScroll}
          className={cn(
            'flex items-start gap-3 overflow-x-auto pb-3',
            active ? 'snap-none' : 'snap-x snap-mandatory md:snap-none',
          )}
        >
          {stages.map((s) => (
            <Column
              key={s.id}
              stage={s}
              ids={cols[colId(s.id)] ?? []}
              cards={byId}
              stages={stages}
              dragging={active !== null}
              onOpen={open}
              onMoveTo={moveTo}
              today={today}
            />
          ))}
        </div>
        <DragOverlay>
          {activeCard && (
            <div
              className={cn(
                'flex cursor-grabbing flex-col gap-1.5 rounded-md border bg-surface-2 p-3 shadow-e3',
                activeCard.snoozed ? 'border-dashed border-snoozed' : 'border-primary',
              )}
            >
              <CardBody card={activeCard} today={today} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
      {statusDialog}
      <CloseDialogs
        key={closing ? `${closing.dealId}-${closing.kind}` : 'none'}
        closing={closing}
        onClose={() => {
          const o = closeOriginRef.current;

          if (o) refocus(o.id, o.part, o.from);

          closeOriginRef.current = null;
          setClosing(null);
        }}
        onDone={() => {
          const o = closeOriginRef.current;

          if (o) refocus(o.id, o.part, o.to);

          closeOriginRef.current = null;
          setClosing(null);
          router.refresh();
        }}
      />
    </div>
  );
}
