import { createLoader, parseAsBoolean, parseAsInteger, parseAsStringLiteral } from 'nuqs/server';

import { type DashboardFilters, type Period } from '@/lib/services/dashboard';

export const PERIODS = ['7', '30', '90', 'all'] as const;

/**
 * Normalizes the period received as text (URL, MCP) or number into `Period`. It
 * lives here, and not in `services/dashboard`, so the browser bundle does not
 * puxar o banco.
 */
export const toPeriod = (p: '30' | '7' | '90' | 'all' | 30 | 7 | 90): Period =>
  p === 'all' ? 'all' : (Number(p) as 30 | 7 | 90);

export const periodLabel = {
  '7': '7 dias',
  '30': '30 dias',
  '90': '90 dias',
  'all': 'Tudo',
} as const;

/**
 * Home screen filters in the URL (SPEC 6.1): client (nuqs) and server
 * (createLoader) use the same design.
 */
export const dashboardSearchParams = {
  period: parseAsStringLiteral(PERIODS).withDefault('30'),
  niche: parseAsInteger,
  region: parseAsInteger,
  includeSnoozed: parseAsBoolean.withDefault(false),
};

const load = createLoader(dashboardSearchParams);

export function parseDashboardFilters(
  params: Record<string, string | string[] | undefined>,
): DashboardFilters {
  const p = load(params);

  return {
    period: toPeriod(p.period),
    niche: p.niche,
    region: p.region,
    includeSnoozed: p.includeSnoozed,
  };
}
