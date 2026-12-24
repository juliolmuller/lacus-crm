import { z } from 'zod';

import { type ErrorKey, errors } from '@/lib/i18n/messages/errors';

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Active deal: not postponed, or its resume date has arrived. `today` is the
 * São Paulo date ("YYYY-MM-DD").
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
 * Same day one year later; Feb 29 becomes Feb 28.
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

/**
 * Resume date for a quick choice, counted from `today` in calendar days (1
 * week) or months (clamped to the end of the month).
 */
export function dealSnoozePresetDate(preset: DealSnoozePreset, today: string): string {
  if (preset === '1w') return addDays(today, 7);

  return addMonths(today, preset === '1m' ? 1 : 3);
}

/**
 * Catalog key (`m.errors[key]`) of what is wrong with the resume date, or
 * `null` when valid.
 */
export function validateSnoozeUntil(until: string, today: string): ErrorKey | null {
  if (until === '') return 'resumeDateRequired';

  if (!isRealDate(until)) return 'invalidDate';

  if (until <= today) return 'resumeDatePast';

  if (until > addOneYear(today)) return 'resumeDateTooFar';

  return null;
}

/**
 * Zod schema for the resume date, relative to `today` (São Paulo). The issue
 * carries the catalog key in `params` (see `firstIssueMessage`).
 */
export function dealSnoozeUntil(today: string): z.ZodType<string> {
  return z.string({ error: errors['pt-BR'].invalidDate }).superRefine((v, ctx) => {
    const key = validateSnoozeUntil(v, today);

    if (key) ctx.addIssue({ code: 'custom', message: errors['pt-BR'][key], params: { key } });
  });
}
