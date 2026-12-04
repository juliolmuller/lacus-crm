const TZ = 'America/Sao_Paulo';

/**
 * Current year in the America/Sao_Paulo time zone.
 */
export const currentYear = (now = new Date()): number =>
  Number(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric' }).format(now));

/**
 * "19/11/2026 14:30" in São Paulo.
 */
export const formatWhen = (d: Date): string =>
  new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(d);

/**
 * "R$ 1.500,00"; null/empty becomes "—".
 */
export const formatMoney = (v: null | number | string | undefined): string =>
  v === null || v === undefined || v === ''
    ? '—'
    : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * 0.6667 becomes "67%"; null (zero denominator) becomes "—".
 */
export const formatPercent = (rate: null | number): string =>
  rate === null ? '—' : `${Math.round(rate * 100)}%`;

/**
 * Resume date "YYYY-MM-DD" as "dd/mm" (same year as `today`) or "dd/mm/yyyy".
 * Splits the string instead of going through `Date`, to avoid timezone drift.
 */
export const formatResumeDate = (ymd: string, today: string): string => {
  const [y, m, d] = ymd.split('-');

  return y === today.slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${y}`;
};
