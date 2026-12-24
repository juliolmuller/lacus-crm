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
import { Archive, ArchiveRestore, GripVertical, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import {
  archiveStageAction,
  reorderStagesAction,
  saveStageAction,
} from '@/app/(app)/settings/actions';
import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { bareControl } from '@/components/ui/field';
import { sortableAccessibility } from '@/components/ui/sortable-accessibility';
import { stageColors } from '@/lib/funnel/status-sync';
import { contactStatuses } from '@/lib/leads/labels';
import { cn } from '@/lib/utils';

export interface StageRow {
  archived: boolean;
  color: string;
  defaultProbability: null | number;
  id: number;
  isLost: boolean;
  isWon: boolean;
  leadStatus: (typeof contactStatuses)[number] | null;
  name: string;
  open: number;
}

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

/**
 * One row per stage: edit and save, archive and drag (or Space + arrows) to
 * reorder.
 */
function Row({ s, onChanged }: { onChanged: () => void; s: StageRow }): React.JSX.Element {
  const m = useMessages();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: s.id,
    attributes: { roleDescription: m.funnel.stages.role },
  });
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ error?: string; ok: boolean }>, ok: string): void =>
    start(async () => {
      const r = await fn();

      if (!r.ok) {
        toast.error(r.error ?? m.errors.unknown);

        return;
      }

      toast.success(ok);
      onChanged();
    });
  const tag = s.isWon ? m.funnel.stages.wonStage : s.isLost ? m.funnel.stages.lostStage : null;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'rounded-md border border-border bg-surface-2 p-3',
        isDragging && 'opacity-60',
        s.archived && 'opacity-70',
      )}
    >
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();

          const f = new FormData(e.currentTarget);
          const prob = String(f.get('prob')).trim();

          run(
            () =>
              saveStageAction(s.id, {
                name: f.get('name'),
                color: f.get('color'),
                defaultProbability: prob ? Number(prob) : null,
                leadStatus: f.get('leadStatus') || null,
              }),
            m.funnel.stages.saved,
          );
        }}
      >
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={m.funnel.stages.reorder(s.name)}
          className="grid size-9 cursor-grab place-items-center rounded-md text-text-muted hover:bg-surface-3"
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
        <span
          aria-hidden
          className={cn('mb-3 size-3 rounded-full', dot[s.color] ?? 'bg-stage-1')}
        />
        <label className="flex min-w-40 flex-1 flex-col gap-1 text-label">
          {m.funnel.stages.name}
          <input
            name="name"
            defaultValue={s.name}
            required
            maxLength={40}
            className={bareControl}
          />
        </label>
        <label className="flex flex-col gap-1 text-label">
          {m.funnel.stages.color}
          <select name="color" defaultValue={s.color} className={bareControl}>
            {stageColors.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="flex w-24 flex-col gap-1 text-label">
          {m.funnel.stages.probability}
          <input
            name="prob"
            type="number"
            min={0}
            max={100}
            defaultValue={s.defaultProbability ?? ''}
            className={bareControl}
          />
        </label>
        <label className="flex flex-col gap-1 text-label">
          {m.funnel.stages.leadStatus}
          <select name="leadStatus" defaultValue={s.leadStatus ?? ''} className={bareControl}>
            <option value="">{m.funnel.stages.unchanged}</option>
            {contactStatuses.map((c) => (
              <option key={c} value={c}>
                {m.labels.status[c]}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="sm" loading={pending}>
          {m.common.save}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() =>
            run(
              () => archiveStageAction(s.id, !s.archived),
              s.archived ? m.funnel.stages.restored : m.funnel.stages.archived,
            )
          }
        >
          {s.archived ? (
            <ArchiveRestore className="size-4" aria-hidden />
          ) : (
            <Archive className="size-4" aria-hidden />
          )}
          {s.archived ? m.funnel.stages.restore : m.funnel.stages.archive}
        </Button>
      </form>
      <p className="mt-2 text-label text-text-muted">
        {tag ? `${tag} ` : ''}
        {m.funnel.stages.deals(s.open)}
        {s.archived ? ` · ${m.funnel.stages.archivedNote}` : ''}
      </p>
    </li>
  );
}

export function StageSettings({ stages }: { stages: StageRow[] }): React.JSX.Element {
  const m = useMessages();
  const router = useRouter();
  const [rows, setRows] = useState(stages);
  const [prev, setPrev] = useState(stages);

  if (stages !== prev) {
    setPrev(stages);
    setRows(stages);
  }

  const [adding, startAdd] = useTransition();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = async ({ active, over }: DragEndEvent): Promise<undefined> => {
    if (!over || active.id === over.id) return;

    const before = rows;
    const next = arrayMove(
      rows,
      rows.findIndex((r) => r.id === active.id),
      rows.findIndex((r) => r.id === over.id),
    );

    setRows(next);

    const r = await reorderStagesAction(next.map((x) => x.id)).catch(() => ({
      ok: false as const,
      error: m.errors.offlineShort,
    }));

    if (!r.ok) {
      setRows(before);

      toast.error(r.error);

      return;
    }

    router.refresh();
  };

  return (
    <div className="flex flex-col gap-4">
      <DndContext
        id="etapas"
        sensors={sensors}
        collisionDetection={closestCenter}
        accessibility={sortableAccessibility(m.common.sortable, rows)}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={rows.map((r) => r.id)} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col gap-3">
            {rows.map((s) => (
              <Row
                key={`${s.id}-${s.name}-${s.color}-${s.archived}`}
                s={s}
                onChanged={() => router.refresh()}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <form
        className="flex flex-wrap items-end gap-3 rounded-md border border-dashed border-border-strong p-3"
        onSubmit={(e) => {
          e.preventDefault();

          const form = e.currentTarget;
          const f = new FormData(form);

          startAdd(async () => {
            const r = await saveStageAction(null, {
              name: f.get('name'),
              color: 'stage-5',
              defaultProbability: null,
              leadStatus: null,
            });

            if (!r.ok) {
              toast.error(r.error);

              return;
            }

            toast.success(m.funnel.stages.created);
            form.reset();
            router.refresh();
          });
        }}
      >
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-label">
          {m.funnel.stages.newStage}
          <input
            name="name"
            required
            maxLength={40}
            placeholder={m.funnel.stages.placeholder}
            className={bareControl}
          />
        </label>
        <Button type="submit" size="sm" variant="secondary" loading={adding}>
          <Plus className="size-4" aria-hidden />
          {m.funnel.stages.add}
        </Button>
      </form>
    </div>
  );
}
