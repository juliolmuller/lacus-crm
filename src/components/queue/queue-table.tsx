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
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { bareControl } from '@/components/ui/field';
import { formatWhen } from '@/lib/format';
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

const statusFilters = [
  ['', 'Todos'],
  ['pending', 'Pendente'],
  ['done', 'Concluído'],
  ['error', 'Com erro'],
  ['skipped', 'Pulado'],
] as const;

const label = (r: QueueRow): React.JSX.Element =>
  r.skipped ? (
    <Badge>Pulado</Badge>
  ) : r.status === 'done' ? (
    <Badge tone="success">Concluído</Badge>
  ) : r.status === 'error' ? (
    <Badge tone="danger">Com erro</Badge>
  ) : (
    <Badge tone="primary">Pendente</Badge>
  );

interface Actions {
  busy: boolean;
  run: (fn: () => Promise<{ error?: string; ok: boolean }>, ok: string) => void;
}

function Row({ r, a, canDrag }: { a: Actions; canDrag: boolean; r: QueueRow }): React.JSX.Element {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: r.position,
    disabled: !canDrag,
    attributes: { roleDescription: 'item da fila reordenável' },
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
            aria-label={`Reordenar ${r.region} ${r.niche}`}
            className="grid size-8 cursor-grab place-items-center rounded-md text-text-muted hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <GripVertical className="size-4" aria-hidden />
          </button>
          <span className="tabular">{r.position}</span>
        </div>
      </td>
      <td className={cell}>{r.region}</td>
      <td className={cell}>{r.niche}</td>
      <td className={cell}>{label(r)}</td>
      <td className={cn(cell, 'tabular')}>
        {r.executedAt ? formatWhen(new Date(r.executedAt)) : '—'}
      </td>
      <td className={cn(cell, 'tabular')}>{r.status === 'pending' ? '—' : r.leadsAdded}</td>
      <td className={cell}>{r.notes ?? '—'}</td>
      <td className={cell}>
        {r.lease === 'active' && r.leaseUntil ? (
          <Badge tone="warning">
            Em andamento até {formatWhen(new Date(r.leaseUntil)).slice(-5)}
          </Badge>
        ) : r.lease === 'expired' ? (
          <Badge>Lease vencido</Badge>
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
              onClick={() => a.run(() => moveToTopAction(r.position), 'Movido para o topo')}
            >
              Mover para o topo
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
                  r.skipped ? 'Item reativado' : 'Item pulado',
                )
              }
            >
              {r.skipped ? 'Reativar' : 'Pular'}
            </Button>
          )}
          {r.status !== 'pending' && (
            <Button
              size="sm"
              variant="ghost"
              disabled={a.busy}
              onClick={() => a.run(() => markPendingAction(r.position), 'Marcado como pendente')}
            >
              Marcar como pendente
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
        toast.error(r.error ?? 'Erro');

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
    run(() => reorderQueueAction(next.map((r) => r.position)), 'Ordem salva');
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-label">
          Status
          <select
            aria-label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className={bareControl}
          >
            {statusFilters.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-label">
          Cidade
          <select
            aria-label="Cidade"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className={bareControl}
          >
            <option value="">Todas</option>
            {cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-label">
          Nicho
          <select
            aria-label="Nicho"
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            className={bareControl}
          >
            <option value="">Todos</option>
            {niches.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {filtered && (
          <p className="text-label text-text-muted">Limpe os filtros para arrastar e reordenar.</p>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <DndContext
          id="fila-dnd"
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
        >
          <SortableContext
            items={items.map((r) => r.position)}
            strategy={verticalListSortingStrategy}
          >
            <table className="w-full min-w-[60rem] text-left text-body">
              <thead className="bg-surface-1 text-label text-text-muted">
                <tr>
                  {[
                    'Ordem',
                    'Região',
                    'Nicho',
                    'Status',
                    'Executado em',
                    'Leads adicionados',
                    'Observações',
                    'Lease',
                    '',
                  ].map((h) => (
                    <th key={h} scope="col" className="px-2 py-2">
                      {h}
                    </th>
                  ))}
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
          title={filtered ? 'Nenhum item com esses filtros' : 'A fila está vazia'}
          action={
            filtered ? (
              <Button
                onClick={() => {
                  setStatus('');
                  setCity('');
                  setNiche('');
                }}
              >
                Limpar filtros
              </Button>
            ) : (
              <Link href="/settings#tokens" className={buttonVariants()}>
                Conectar a rotina
              </Link>
            )
          }
        >
          {filtered
            ? 'Ajuste os filtros para ver os itens.'
            : 'A rotina de prospecção preenche a fila; os tokens e conectores ficam em Configurações.'}
        </EmptyState>
      )}
    </div>
  );
}
