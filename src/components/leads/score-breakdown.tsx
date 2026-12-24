'use client';

import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { ScoreBadge } from '@/components/ui/badge';
import { type ScoreBreakdown as Breakdown, type ScoreWeights } from '@/lib/score';

const CRITERIA = [
  'website',
  'reputation',
  'marketing',
  'ticket',
  'directContact',
  'competition',
] as const satisfies Array<keyof Breakdown>;

/**
 * Score with the per-criterion breakdown (points earned / weight).
 */
export function ScoreBreakdown({
  score,
  breakdown,
  weights,
}: {
  breakdown: Breakdown | null;
  score: number;
  weights: ScoreWeights;
}): React.JSX.Element {
  const m = useMessages();
  const format = useFormat();

  return (
    <section
      aria-labelledby="score-title"
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface-2 p-4"
    >
      <div className="flex items-center justify-between">
        <h3 id="score-title" className="text-lead">
          {m.leads.score.title}
        </h3>
        <ScoreBadge score={score} />
      </div>
      {breakdown ? (
        <ul className="flex flex-col gap-2">
          {CRITERIA.map((k) => {
            const got = breakdown[k] ?? 0;
            const max = weights[k];

            return (
              <li key={k} className="flex flex-col gap-1">
                <div className="flex justify-between text-body">
                  <span>{m.leads.score.criteria[k]}</span>
                  <span className="tabular text-text-muted">
                    {Number.isInteger(got) ? got : format.rating(got)} / {max}
                  </span>
                </div>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-surface-3"
                  role="presentation"
                >
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${max ? Math.min(100, (got / max) * 100) : 0}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-body text-text-muted">{m.leads.score.notComputed}</p>
      )}
    </section>
  );
}
