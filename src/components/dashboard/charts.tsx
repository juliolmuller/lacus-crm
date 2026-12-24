'use client';

import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';

import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';

export interface BarDatum {
  /**
   * Brand color; default: series 1.
   */
  fill?: string;
  name: string;
  /**
   * Direct label at the end of the bar (e.g. "12 · R$ 3.000,00")
   */
  text: string;
  value: number;
}

/**
 * Summary for screen readers: the chart is an image and the table carries the
 * same numbers.
 */
function DataTable({
  caption,
  head,
  rows,
}: {
  caption: string;
  head: string[];
  rows: string[][];
}): React.JSX.Element {
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              {r.map((c, i) =>
                i ? (
                  // eslint-disable-next-line @eslint-react/no-array-index-key -- cells are positional columns
                  <td key={i}>{c}</td>
                ) : (
                  // eslint-disable-next-line @eslint-react/no-array-index-key -- cells are positional columns
                  <th key={i} scope="row">
                    {c}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Horizontal bars of a single series (magnitude): direct label, discreet grid,
 * one color.
 */
export function HBarChart({
  data,
  label,
  labelWidth = 56,
  nameWidth = 120,
}: {
  data: BarDatum[];
  /**
   * What the chart shows; becomes the alternative text and the table caption.
   */
  label: string;
  /**
   * Space on the right for the direct label.
   */
  labelWidth?: number;
  nameWidth?: number;
}): React.JSX.Element {
  const m = useMessages();
  const height = data.length * 34 + 8;

  return (
    <figure className="flex flex-col">
      <div role="img" aria-label={label} className="w-full">
        <ChartContainer
          config={{ value: { label: m.dashboard.charts.total, color: 'var(--chart-1)' } }}
          className="aspect-auto w-full"
          style={{ height }}
        >
          <BarChart
            data={data}
            layout="vertical"
            accessibilityLayer={false}
            margin={{ top: 0, right: labelWidth, bottom: 0, left: 0 }}
            barCategoryGap={8}
          >
            <XAxis type="number" hide domain={[0, 'dataMax']} />
            <YAxis
              type="category"
              dataKey="name"
              width={nameWidth}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v: string) => {
                const max = Math.floor(nameWidth / 6.5);

                return v.length > max ? `${v.slice(0, max - 1)}…` : v;
              }}
            />
            <ChartTooltip
              cursor={{ fill: 'var(--surface-3)', opacity: 0.6 }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <div className="rounded-md border border-border-strong bg-surface-2 px-3 py-2 text-label shadow-e2">
                    <p className="font-medium text-text">
                      {(payload[0]!.payload as BarDatum).name}
                    </p>
                    <p className="tabular text-text-muted">
                      {(payload[0]!.payload as BarDatum).text}
                    </p>
                  </div>
                ) : null
              }
            />
            <Bar
              dataKey="value"
              radius={[0, 4, 4, 0]}
              barSize={16}
              minPointSize={3}
              isAnimationActive={false}
            >
              {data.map((d) => (
                <Cell key={d.name} fill={d.fill ?? 'var(--color-value)'} />
              ))}
              <LabelList
                dataKey="text"
                content={({ x, y, width, height, index }) => (
                  <text
                    x={Number(x) + Number(width) + 6}
                    y={Number(y) + Number(height) / 2}
                    dy="0.35em"
                    className="tabular fill-text text-label"
                  >
                    {data[Number(index)]?.text}
                  </text>
                )}
              />
            </Bar>
          </BarChart>
        </ChartContainer>
      </div>
      <DataTable
        caption={label}
        head={[m.dashboard.charts.item, m.dashboard.charts.value]}
        rows={data.map((d) => [d.name, d.text])}
      />
    </figure>
  );
}

/**
 * 14-day line with the dashed daily budget; the tooltip shows day and value.
 */
export function Sparkline({
  data,
  budget,
  label,
}: {
  budget: number;
  data: Array<{ name: string; requests: number }>;
  label: string;
}): React.JSX.Element {
  const m = useMessages();
  const format = useFormat();
  const top = Math.max(budget, ...data.map((d) => d.requests), 1);

  return (
    <figure className="flex flex-col">
      <div role="img" aria-label={label} className="w-full">
        <ChartContainer
          config={{
            requests: { label: m.dashboard.charts.requests, color: 'var(--chart-1)' },
          }}
          className="aspect-auto h-16 w-full"
        >
          <LineChart
            data={data}
            accessibilityLayer={false}
            margin={{ top: 4, right: 4, bottom: 4, left: 4 }}
          >
            <XAxis dataKey="name" hide />
            <YAxis hide domain={[0, top]} />
            <ReferenceLine y={budget} stroke="var(--danger)" strokeDasharray="3 3" />
            <ChartTooltip
              cursor={{ stroke: 'var(--border-strong)' }}
              content={<ChartTooltipContent />}
            />
            <Line
              type="monotone"
              dataKey="requests"
              stroke="var(--color-requests)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: 'var(--surface-1)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartContainer>
      </div>
      <DataTable
        caption={label}
        head={[m.dashboard.charts.day, m.dashboard.charts.requests]}
        rows={data.map((d) => [d.name, format.number(d.requests)])}
      />
    </figure>
  );
}
