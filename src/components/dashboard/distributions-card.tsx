import { getFormat, getMessages } from '@/lib/i18n/server';
import { type Distributions } from '@/lib/services/dashboard';

import { type BarDatum, HBarChart } from './charts';
import { Empty, Panel } from './panel';

function Block({
  title,
  children,
}: {
  children: React.ReactNode;
  title: string;
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h3 className="text-label font-semibold text-text-muted">{title}</h3>
      {children}
    </div>
  );
}

/**
 * Leads by status, niche (top 10), region (top 10) and score band, in the
 * chosen period.
 */
export async function DistributionsCard({ d }: { d: Distributions }): Promise<React.JSX.Element> {
  const [m, format] = await Promise.all([getMessages(), getFormat()]);
  const bars = (rows: Array<{ count: number; fill?: string; name: string }>): BarDatum[] =>
    rows.map((r) => ({
      name: r.name,
      value: r.count,
      text: format.number(r.count),
      fill: r.fill,
    }));
  const total = d.score.high + d.score.mid + d.score.low;
  const { green, yellow } = d.score.thresholds;

  return (
    <Panel title={m.dashboard.distributions.title}>
      {total === 0 ? (
        <Empty>{m.dashboard.distributions.empty}</Empty>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Block title={m.dashboard.distributions.byStatus}>
            <HBarChart
              label={m.dashboard.distributions.leadsByStatus}
              data={bars(
                d.status.map((s) => ({ name: m.labels.status[s.status], count: s.count })),
              )}
            />
          </Block>
          <Block title={m.dashboard.distributions.byScore}>
            <HBarChart
              label={m.dashboard.distributions.leadsByScore}
              nameWidth={128}
              data={bars([
                {
                  name: m.dashboard.distributions.high(green),
                  count: d.score.high,
                  fill: 'var(--success)',
                },
                {
                  name: m.dashboard.distributions.mid(yellow, green - 1),
                  count: d.score.mid,
                  fill: 'var(--warning)',
                },
                {
                  name: m.dashboard.distributions.low(yellow),
                  count: d.score.low,
                  fill: 'var(--danger)',
                },
              ])}
            />
          </Block>
          <Block title={m.dashboard.distributions.byNiche}>
            <HBarChart
              label={m.dashboard.distributions.leadsByNiche}
              nameWidth={170}
              data={bars(d.niche.map((r) => ({ name: r.label, count: r.count })))}
            />
          </Block>
          <Block title={m.dashboard.distributions.byRegion}>
            <HBarChart
              label={m.dashboard.distributions.leadsByRegion}
              nameWidth={150}
              data={bars(
                d.region.map((r) => ({
                  name: r.label.replace(/^[A-Z]{2} - /, ''),
                  count: r.count,
                })),
              )}
            />
          </Block>
        </div>
      )}
    </Panel>
  );
}
