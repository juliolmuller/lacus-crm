'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { deleteRuleAction, saveRuleAction } from '@/app/(app)/settings/actions';
import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, SelectField } from '@/components/ui/field';
import { addBusinessDays, type BusinessCalendar } from '@/lib/followups/business-days';
import { directionLabel, interactionTypes, outcomeLabel } from '@/lib/leads/labels';
import { type RuleInput } from '@/lib/services/followup-settings';

export type RuleRowView = { id: number } & RuleInput;
type Step = RuleInput['cadence'][number];

const triggers = [
  'deal_created',
  'deal_stage_entered',
  'interaction_logged',
] as const satisfies ReadonlyArray<RuleInput['trigger']>;
const directions = Object.keys(directionLabel) as Array<keyof typeof directionLabel>;
const outcomes = Object.keys(outcomeLabel) as Array<keyof typeof outcomeLabel>;

const blank: RuleInput = {
  name: '',
  active: true,
  trigger: 'interaction_logged',
  stageId: null,
  interactionOutcome: null,
  interactionDirection: null,
  interactionType: null,
  cadence: [{ offsetBusinessDays: 2, time: '09:30', title: 'Follow-up' }],
  cancelOn: { inboundInteraction: true, stageLeft: true },
};

/**
 * Simulator: dates the cadence would generate from a date, with holidays and
 * weekends.
 */
function Simulator({
  cadence,
  calendar,
  today,
}: {
  cadence: Step[];
  calendar: BusinessCalendar;
  today: string;
}): React.JSX.Element {
  const t = useMessages().settings.followups;
  const format = useFormat();
  const [base, setBase] = useState(today);

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-surface-1 p-3">
      <Field
        label={t.simulator}
        type="date"
        value={base}
        onChange={(e) => setBase(e.target.value)}
      />
      {base && (
        <ol className="flex flex-col gap-1 text-body" aria-label={t.simulated}>
          {cadence.map((s, i) => (
            // eslint-disable-next-line @eslint-react/no-array-index-key -- steps have no identity besides their position
            <li key={i}>
              <span className="text-text-muted">{s.title || t.step(i + 1)}:</span>{' '}
              {t.simulatedAt(
                format.weekday(addBusinessDays(base, s.offsetBusinessDays, calendar)),
                s.time,
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function FollowupSettings({
  rules,
  stages,
  templates,
  calendar,
  today,
}: {
  calendar: BusinessCalendar;
  rules: RuleRowView[];
  stages: Array<{ id: number; name: string }>;
  templates: Array<{ key: string; name: string }>;
  today: string;
}): React.JSX.Element {
  const m = useMessages();
  const t = m.settings.followups;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<{ id: null | number; rule: RuleInput } | null>(null);
  const r = editing?.rule;
  const set = (patch: Partial<RuleInput>): void =>
    setEditing((e) => e && { ...e, rule: { ...e.rule, ...patch } });
  const setStep = (i: number, patch: Partial<Step>): void =>
    set({ cadence: r!.cadence.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const done = (ok: string): void => {
    toast.success(ok);
    setEditing(null);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {rules.map((x) => (
          <li
            key={x.id}
            className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-border bg-surface-2 p-3"
          >
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-body font-medium">
                {x.name}
                <Badge tone={x.active ? 'success' : 'neutral'}>
                  {x.active ? t.active : t.inactive}
                </Badge>
              </p>
              <p className="text-label text-text-muted">
                {t.trigger[x.trigger]} ·{' '}
                {x.cadence.map((s) => `${t.offset(s.offsetBusinessDays)} ${s.time}`).join(', ')}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEditing({ id: x.id, rule: structuredClone(x) })}
            >
              {t.edit}
            </Button>
          </li>
        ))}
      </ul>
      <div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setEditing({ id: null, rule: structuredClone(blank) })}
        >
          <Plus className="size-4" aria-hidden />
          {t.newRule}
        </Button>
      </div>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? t.editRule : t.newRule}
        wide
        description={t.description}
      >
        {r && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await saveRuleAction(editing!.id, r);

                if (!res.ok) {
                  toast.error(res.error);

                  return;
                }

                done(t.saved);
              });
            }}
          >
            <Field
              label={t.name}
              value={r.name}
              onChange={(e) => set({ name: e.target.value })}
              required
            />
            <label className="flex items-center gap-2 text-body">
              <input
                type="checkbox"
                checked={r.active}
                onChange={(e) => set({ active: e.target.checked })}
              />
              {t.active}
            </label>
            <SelectField
              label={t.triggerField}
              value={r.trigger}
              onChange={(e) => set({ trigger: e.target.value as RuleInput['trigger'] })}
            >
              {triggers.map((v) => (
                <option key={v} value={v}>
                  {t.trigger[v]}
                </option>
              ))}
            </SelectField>
            {r.trigger === 'interaction_logged' ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <SelectField
                  label={t.direction}
                  value={r.interactionDirection ?? ''}
                  onChange={(e) =>
                    set({
                      interactionDirection: (e.target.value
                        || null) as RuleInput['interactionDirection'],
                    })
                  }
                >
                  <option value="">{t.any}</option>
                  {directions.map((v) => (
                    <option key={v} value={v}>
                      {m.labels.direction[v]}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  label={t.type}
                  value={r.interactionType ?? ''}
                  onChange={(e) =>
                    set({
                      interactionType: (e.target.value || null) as RuleInput['interactionType'],
                    })
                  }
                >
                  <option value="">{t.any}</option>
                  {interactionTypes.map((v) => (
                    <option key={v} value={v}>
                      {m.labels.interaction[v]}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  label={t.outcome}
                  value={r.interactionOutcome ?? ''}
                  onChange={(e) => set({ interactionOutcome: e.target.value || null })}
                >
                  <option value="">{t.any}</option>
                  {outcomes.map((v) => (
                    <option key={v} value={v}>
                      {m.labels.outcome[v]}
                    </option>
                  ))}
                </SelectField>
              </div>
            ) : (
              <SelectField
                label={t.stage}
                value={r.stageId ?? ''}
                onChange={(e) => set({ stageId: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">{t.anyStage}</option>
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </SelectField>
            )}

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-label">{t.cadence}</legend>
              {r.cadence.map((s, i) => (
                <div
                  // eslint-disable-next-line @eslint-react/no-array-index-key -- steps have no identity besides their position; reordering rewrites values by index
                  key={i}
                  className="grid grid-cols-[5rem_6rem_minmax(0,1fr)] items-end gap-2 rounded-md border border-border p-2 sm:grid-cols-[5rem_6rem_minmax(0,1fr)_9rem_auto]"
                >
                  <Field
                    label={t.businessDays}
                    type="number"
                    value={s.offsetBusinessDays}
                    onChange={(e) => setStep(i, { offsetBusinessDays: Number(e.target.value) })}
                  />
                  <Field
                    label={t.time}
                    type="time"
                    value={s.time}
                    onChange={(e) => setStep(i, { time: e.target.value })}
                    required
                  />
                  <Field
                    label={t.stepTitle}
                    value={s.title}
                    onChange={(e) => setStep(i, { title: e.target.value })}
                    required
                  />
                  <SelectField
                    label={t.template}
                    value={s.templateKey ?? ''}
                    onChange={(e) => setStep(i, { templateKey: e.target.value || undefined })}
                  >
                    <option value="">{t.noTemplate}</option>
                    {templates.map((x) => (
                      <option key={x.key} value={x.key}>
                        {x.name}
                      </option>
                    ))}
                  </SelectField>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={t.removeStep(i + 1)}
                    disabled={r.cadence.length === 1}
                    onClick={() => set({ cadence: r.cadence.filter((_, j) => j !== i) })}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                  {i === r.cadence.length - 1 && (
                    <label className="col-span-full flex items-center gap-2 text-label text-text-muted">
                      <input
                        type="checkbox"
                        checked={s.suggestStatus === 'no_response'}
                        onChange={(e) =>
                          setStep(i, {
                            suggestStatus: e.target.checked ? 'no_response' : undefined,
                          })
                        }
                      />
                      {t.suggestNoResponse}
                    </label>
                  )}
                </div>
              ))}
              <div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    set({
                      cadence: [
                        ...r.cadence,
                        { offsetBusinessDays: 5, time: '09:30', title: 'Follow-up' },
                      ],
                    })
                  }
                >
                  <Plus className="size-4" aria-hidden />
                  {t.addStep}
                </Button>
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-label">{t.cancelWhen}</legend>
              <label className="flex items-center gap-2 text-body">
                <input
                  type="checkbox"
                  checked={!!r.cancelOn.inboundInteraction}
                  onChange={(e) =>
                    set({ cancelOn: { ...r.cancelOn, inboundInteraction: e.target.checked } })
                  }
                />
                {t.cancelInbound}
              </label>
              <label className="flex items-center gap-2 text-body">
                <input
                  type="checkbox"
                  checked={!!r.cancelOn.stageLeft}
                  onChange={(e) =>
                    set({ cancelOn: { ...r.cancelOn, stageLeft: e.target.checked } })
                  }
                />
                {t.cancelStageLeft}
              </label>
            </fieldset>

            <Simulator cadence={r.cadence} calendar={calendar} today={today} />

            <div className="flex justify-between gap-2">
              {editing?.id ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-danger-text"
                  onClick={() => {
                    if (!window.confirm(t.confirmDelete)) return;

                    start(async () => {
                      const res = await deleteRuleAction(editing.id!);

                      if (!res.ok) {
                        toast.error(res.error);

                        return;
                      }

                      done(t.deleted);
                    });
                  }}
                >
                  {t.delete}
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                  {m.common.cancel}
                </Button>
                <Button type="submit" loading={pending}>
                  {m.common.save}
                </Button>
              </div>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
