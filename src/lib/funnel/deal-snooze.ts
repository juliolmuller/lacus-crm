import { z } from 'zod';

const YMD = /^\d{4}-\d{2}-\d{2}$/;

const MSG_INVALID = 'Data inválida.';
export const MSG_REQUIRED = 'Informe a data de retomada.';
const MSG_PAST = 'A data de retomada precisa ser depois de hoje.';
const MSG_FAR = 'A data de retomada pode ser no máximo daqui a um ano.';

/**
 * Negociação ativa: não adiada ou com a data de retomada já chegada. `today` é
 * a data de São Paulo ("AAAA-MM-DD").
 */
export function isDealActive(snoozedUntil: null | string, today: string): boolean {
  return snoozedUntil === null || snoozedUntil <= today;
}

function isRealDate(ymd: string): boolean {
  if (!YMD.test(ymd)) return false;

  const d = new Date(`${ymd}T00:00:00Z`);

  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === ymd;
}

/**
 * Same day `n` months later, clamped to the last day of the target month
 * (2026-01-31 + 1 month → 2026-02-28).
 */
function addMonths(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + n, d));

  if (target.getUTCDate() !== d) target.setUTCDate(0);

  return target.toISOString().slice(0, 10);
}

/**
 * Mesmo dia um ano depois; 29/02 vira 28/02.
 */
export function addOneYear(ymd: string): string {
  return addMonths(ymd, 12);
}

/**
 * Calendar-day arithmetic on a "YYYY-MM-DD" string (UTC math, no DST).
 */
export function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);

  d.setUTCDate(d.getUTCDate() + n);

  return d.toISOString().slice(0, 10);
}

export const dealSnoozePresets = ['1w', '1m', '3m'] as const;
export type DealSnoozePreset = (typeof dealSnoozePresets)[number];

export const dealSnoozePresetLabel: Record<DealSnoozePreset, string> = {
  '1w': 'Em 1 semana',
  '1m': 'Em 1 mês',
  '3m': 'Em 3 meses',
};

/**
 * Resume date for a quick choice, counted from `today` in calendar days (1
 * week) or months (clamped to the end of the month).
 */
export function dealSnoozePresetDate(preset: DealSnoozePreset, today: string): string {
  if (preset === '1w') return addDays(today, 7);

  return addMonths(today, preset === '1m' ? 1 : 3);
}

/**
 * "dd/mm" within the current São Paulo year, "dd/mm/aaaa" otherwise.
 */
export function formatResumeDate(ymd: string, today: string): string {
  const [y, m, d] = ymd.split('-') as [string, string, string];

  return y === today.slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${y}`;
}

/**
 * Mensagem de erro da data de retomada, ou `null` se válida.
 */
export function validateSnoozeUntil(until: string, today: string): null | string {
  if (until === '') return MSG_REQUIRED;

  if (!isRealDate(until)) return MSG_INVALID;

  if (until <= today) return MSG_PAST;

  if (until > addOneYear(today)) return MSG_FAR;

  return null;
}

/**
 * Schema da data de retomada, relativo a `today` (São Paulo).
 */
export function dealSnoozeUntil(today: string): z.ZodType<string> {
  return z.string({ error: MSG_INVALID }).superRefine((v, ctx) => {
    const msg = validateSnoozeUntil(v, today);

    if (msg) ctx.addIssue({ code: 'custom', message: msg });
  });
}
