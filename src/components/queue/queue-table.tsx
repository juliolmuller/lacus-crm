'use client';

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, ListChecks } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';

import {
  markPendingAction,
  moveToTopAction,
  reorderQueueAction,
  skipQueueAction,
} from '@/app/(app)/automation/actions';
import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { bareControl } from '@/components/ui/field';
import { sortableAccessibility } from '@/components/ui/sortable-accessibility';
import { type Result } from '@/lib/action-result';
import { cn } from '@/lib/utils';

export interface QueueRow {
  executedAt: null | string;
  leadsAdded: number;
  lease: 'active' | 'expired' | null;
  leaseUntil: null | string;
  niche: string;
  notes: null | string;
  position: number;
  region: string;
  skipped: boolean;
  status: 'done' | 'error' | 'pending';
}

const statuses = ['pending', 'done', 'error', 'skipped'] as const;
const statusTone = { pending: 'primary', done: 'success', error: 'danger' } as const;
const columns = [
  'order',
  'region',
  'niche',
  'status',
  'executedAt',
  'leadsAdded',
  'notes',
  'lease',
] as const;

function StatusCell({ r }: { r: QueueRow }): React.JSX.Element {
  const m = useMessages();

  return r.skipped ? (
    <Badge>{m.automation.status.skipped}</Badge>
  ) : (
    <Badge tone={statusTone[r.status]}>{m.automation.status[r.status]}</Badge>
  );
}

interface Actions {
  busy: boolean;
  run: (fn: () => Promise<Result>, ok: string) => void;
}

function Row({ r, a, canDrag }: { a: Actions; canDrag: boolean; r: QueueRow }): React.JSX.Element {
  const m = useMessages();
  const format = useFormat();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: r.position,
    disabled: !canDrag,
    attributes: { roleDescription: m.automation.draggable },
  });
  const cell = 'px-2 py-2 align-top';

  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'border-t border-border',
        isDragging && 'bg-surface-2 opacity-70',
        r.skipped && 'text-text-muted',
      )}
      data-testid={`queue-row-${r.position}`}
    >
      <td className={cell}>
        <div className="flex items-center gap-1">
          <button
            type="button"
            {...attributes}
            {...listeners}
            disabled={!canDrag}
            aria-label={m.automation.reorder(`${r.region} ${r.niche}`)}
            className="grid size-8 cursor-grab place-items-center rounded-md text-text-muted hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <GripVertical className="size-4" aria-hidden />
          </button>
          <span className="tabular">{format.number(r.position)}</span>
        </div>
      </td>
      <td className={cell}>{r.region}</td>
      <td className={cell}>{r.niche}</td>
      <td className={cell}>
        <StatusCell r={r} />
      </td>
      <td className={cn(cell, 'tabular')}>
        {r.executedAt ? format.dateTime(new Date(r.executedAt)) : '—'}
      </td>
      <td className={cn(cell, 'tabular')}>
        {r.status === 'pending' ? '—' : format.number(r.leadsAdded)}
      </td>
      <td className={cell}>{r.notes ?? '—'}</td>
      <td className={cell}>
        {r.lease === 'active' && r.leaseUntil ? (
          <Badge tone="warning">
            {m.automation.leaseActive(format.time(new Date(r.leaseUntil)))}
          </Badge>
        ) : r.lease === 'expired' ? (
          <Badge>{m.automation.leaseExpired}</Badge>
        ) : (
          '—'
        )}
      </td>
      <td className={cell}>
        <div className="flex flex-wrap gap-1">
          {r.status === 'pending' && !r.skipped && (
            <Button
              size="sm"
              variant="ghost"
              disabled={a.busy}
              onClick={() => a.run(() => moveToTopAction(r.position), m.automation.movedToTop)}
            >
              {m.automation.moveToTop}
            </Button>
          )}
          {r.status === 'pending' && (
            <Button
              size="sm"
              variant="ghost"
              disabled={a.busy}
              onClick={() =>
                a.run(
                  () => skipQueueAction(r.position, !r.skipped),
                  r.skipped ? m.automation.reactivated : m.automation.skipped,
                )
              }
            >
              {r.skipped ? m.automation.reactivate : m.automation.skip}
            </Button>
          )}
          {r.status !== 'pending' && (
            <Button
              size="sm"
              variant="ghost"
              disabled={a.busy}
              onClick={() => a.run(() => markPendingAction(r.position), m.automation.markedPending)}
            >
              {m.automation.markPending}
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}

/**
 * Prospecting queue (SPEC 6.5): order editable by dragging (or Space + arrows)
 * and per-item actions.
 */
export function QueueTable({ rows }: { rows: QueueRow[] }): React.JSX.Element {
  const m = useMessages();
  const t = m.automation.filters;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [items, setItems] = useState(rows);
  // a new `rows` from the server (after router.refresh) replaces the local order
  const [seen, setSeen] = useState(rows);

  if (seen !== rows) {
    setSeen(rows);
    setItems(rows);
  }

  const [status, setStatus] = useState('');
  const [city, setCity] = useState('');
  const [niche, setNiche] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const cities = useMemo(
    () => [...new Set(rows.map((r) => r.region.split(' - ')[1] ?? ''))].sort(),
    [rows],
  );
  const niches = useMemo(() => [...new Set(rows.map((r) => r.niche))].sort(), [rows]);
  const filtered = !!(status || city || niche);
  const shown = items.filter(
    (r) =>
      (!status || (status === 'skipped' ? r.skipped : !r.skipped && r.status === status))
      && (!city || r.region.split(' - ')[1] === city)
      && (!niche || r.niche === niche),
  );

  const run: Actions['run'] = (fn, ok) =>
    start(async () => {
      const r = await fn();

      if (!r.ok) {
        toast.error(r.error);

        return;
      }

      toast.success(ok);
      router.refresh();
    });

  function onDragEnd(e: DragEndEvent): void {
    if (!e.over || e.active.id === e.over.id) return;

    const from = items.findIndex((r) => r.position === e.active.id);
    const to = items.findIndex((r) => r.position === e.over!.id);
    const next = arrayMove(items, from, to);

    setItems(next);
    run(() => reorderQueueAction(next.map((r) => r.position)), m.automation.orderSaved);
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-label">
          {t.status}
          <select
            aria-label={t.status}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className={bareControl}
          >
            <option value="">{t.all}</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {m.automation.status[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-label">
          {t.city}
          <select
            aria-label={t.city}
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className={bareControl}
          >
            <option value="">{t.allCities}</option>
            {cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-label">
          {t.niche}
          <select
            aria-label={t.niche}
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            className={bareControl}
          >
            <option value="">{t.all}</option>
            {niches.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {filtered && <p className="text-label text-text-muted">{t.dragHint}</p>}
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <DndContext
          id="fila-dnd"
          sensors={sensors}
          collisionDetection={closestCenter}
          accessibility={sortableAccessibility(
            m.common.sortable,
            items.map((r) => ({ id: r.position, name: `${r.region} ${r.niche}` })),
          )}
          onDragEnd={onDragEnd}
        >
          <SortableContext
            items={items.map((r) => r.position)}
            strategy={verticalListSortingStrategy}
          >
            <table className="w-full min-w-[60rem] text-left text-body">
              <thead className="bg-surface-1 text-label text-text-muted">
                <tr>
                  {columns.map((c) => (
                    <th key={c} scope="col" className="px-2 py-2">
                      {m.automation.columns[c]}
                    </th>
                  ))}
                  <th scope="col" className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <Row
                    key={r.position}
                    r={r}
                    a={{ busy: pending, run }}
                    canDrag={!filtered && !pending}
                  />
                ))}
              </tbody>
            </table>
          </SortableContext>
        </DndContext>
      </div>
      {!shown.length && (
        <EmptyState
          icon={ListChecks}
          title={filtered ? m.automation.empty.filteredTitle : m.automation.empty.title}
          action={
            filtered ? (
              <Button
                onClick={() => {
                  setStatus('');
                  setCity('');
                  setNiche('');
                }}
              >
                {t.clear}
              </Button>
            ) : (
              <Link href="/settings#tokens" className={buttonVariants()}>
                {m.automation.empty.action}
              </Link>
            )
          }
        >
          {filtered ? m.automation.empty.filteredText : m.automation.empty.text}
        </EmptyState>
      )}
    </div>
  );
}
