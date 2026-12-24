import { getFormat, getMessages } from '@/lib/i18n/server';
import { type Funnel } from '@/lib/services/dashboard';

import { type BarDatum, HBarChart } from './charts';
import { Empty, Panel } from './panel';

/**
 * Bars per stage (count and R$) and the conversion between consecutive stages.
 */
export async function FunnelCard({ stages }: { stages: Funnel }): Promise<React.JSX.Element> {
  const m = await getMessages();
  const format = await getFormat();
  const data: BarDatum[] = stages.map((s) => ({
    name: s.name,
    value: s.count,
    text: `${format.number(s.count)} · ${format.money(s.value)}`,
    fill: s.isWon ? 'var(--success)' : s.isLost ? 'var(--danger)' : undefined,
  }));
  const steps = stages.filter((s) => s.toNext);
  const empty = stages.every((s) => s.count === 0 && s.reached === 0);

  return (
    <Panel title={m.dashboard.funnel.title}>
      {empty ? (
        <Empty>{m.dashboard.funnel.empty}</Empty>
      ) : (
        <>
          <HBarChart
            data={data}
            label={m.dashboard.funnel.chart}
            labelWidth={150}
            nameWidth={112}
          />
          <div className="flex flex-col gap-1.5">
            <h3 className="text-label font-semibold text-text-muted">
              {m.dashboard.funnel.conversion}
            </h3>
            <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {steps.map((s) => (
                <div key={s.id} className="flex items-baseline justify-between gap-2 text-body">
                  <dt className="min-w-0 truncate text-text-muted">
                    {s.name} → {s.toNext!.name}
                  </dt>
                  <dd className="tabular font-medium">{format.percent(s.toNext!.rate)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </>
      )}
    </Panel>
  );
}
