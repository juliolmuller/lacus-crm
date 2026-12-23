'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';

import {
  previewScoreAction,
  recomputeScoresAction,
  saveScoreAction,
} from '@/app/(app)/settings/actions';
import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { type ScoreSettings } from '@/lib/score';

const WEIGHTS = [
  'website',
  'reputation',
  'marketing',
  'ticket',
  'directContact',
  'competition',
] as const;

/**
 * Score weights and thresholds (SPEC 4.6): live preview of who changes band,
 * save and recalculate.
 */
export function ScoreSettingsForm({ initial }: { initial: ScoreSettings }): React.JSX.Element {
  const m = useMessages();
  const t = m.settings.score;
  const format = useFormat();
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [preview, setPreview] = useState<{ changed: number; total: number } | null>(null);
  const [pending, start] = useTransition();
  const seqRef = useRef(0);

  useEffect(() => {
    const mine = ++seqRef.current;
    const t = setTimeout(async () => {
      const r = await previewScoreAction(s);

      if (mine === seqRef.current && r.ok) setPreview({ changed: r.changed, total: r.total });
    }, 400);

    return (): void => clearTimeout(t);
  }, [s]);

  const num = (v: string): number => (v === '' ? 0 : Number(v));
  const setW = (k: keyof ScoreSettings['weights'], v: string): void =>
    setS({ ...s, weights: { ...s.weights, [k]: num(v) } });
  const setT = (k: 'green' | 'minRating' | 'minReviews' | 'yellow', v: string): void =>
    setS({ ...s, thresholds: { ...s.thresholds, [k]: num(v) } });
  const setTicket = (k: 'high' | 'low' | 'medium', v: string): void =>
    setS({
      ...s,
      thresholds: { ...s.thresholds, ticketPoints: { ...s.thresholds.ticketPoints, [k]: num(v) } },
    });
  const total = Object.values(s.weights).reduce((a, b) => a + b, 0);

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="mb-2 text-label text-text">{t.weights}</legend>
        {WEIGHTS.map((k) => (
          <Field
            key={k}
            label={t.weight[k]}
            type="number"
            min={0}
            step="any"
            value={s.weights[k]}
            onChange={(e) => setW(k, e.target.value)}
          />
        ))}
      </fieldset>
      <p className="text-label text-text-muted">{t.total(format.number(total))}</p>
      <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <legend className="mb-2 text-label text-text">{t.bands}</legend>
        <Field
          label={t.green}
          type="number"
          min={0}
          max={100}
          value={s.thresholds.green}
          onChange={(e) => setT('green', e.target.value)}
        />
        <Field
          label={t.yellow}
          type="number"
          min={0}
          max={100}
          value={s.thresholds.yellow}
          onChange={(e) => setT('yellow', e.target.value)}
        />
        <Field
          label={t.minRating}
          type="number"
          min={0}
          max={5}
          step="0.1"
          value={s.thresholds.minRating}
          onChange={(e) => setT('minRating', e.target.value)}
        />
        <Field
          label={t.minReviews}
          type="number"
          min={0}
          value={s.thresholds.minReviews}
          onChange={(e) => setT('minReviews', e.target.value)}
        />
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="mb-2 text-label text-text">{t.ticketPoints}</legend>
        {(['high', 'medium', 'low'] as const).map((k) => (
          <Field
            key={k}
            label={t.ticket[k]}
            type="number"
            min={0}
            step="any"
            value={s.thresholds.ticketPoints[k]}
            onChange={(e) => setTicket(k, e.target.value)}
          />
        ))}
      </fieldset>
      <p role="status" data-testid="score-preview" className="text-body">
        {preview ? t.preview(preview.changed, preview.total) : t.calculating}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="secondary"
          loading={pending}
          onClick={() =>
            start(async () => {
              const r = await saveScoreAction(s);

              if (!r.ok) {
                toast.error(r.error);

                return;
              }

              toast.success(t.saved);
              router.refresh();
            })
          }
        >
          {m.common.save}
        </Button>
        <Button
          loading={pending}
          onClick={() =>
            start(async () => {
              const r = await recomputeScoresAction();

              if (!r.ok) {
                toast.error(r.error);

                return;
              }

              toast.success(t.recalculated(r.changed));
              router.refresh();
            })
          }
        >
          {t.recalculate}
        </Button>
      </div>
    </div>
  );
}
