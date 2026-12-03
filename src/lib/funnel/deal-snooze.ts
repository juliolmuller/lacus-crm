import { z } from 'zod';

const YMD = /^\d{4}-\d{2}-\d{2}$/;

const MSG_INVALID = 'Data inválida.';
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
 * Mesmo dia um ano depois; 29/02 vira 28/02.
 */
export function addOneYear(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y + 1, m - 1, d));

  if (target.getUTCMonth() !== m - 1) target.setUTCDate(0);

  return target.toISOString().slice(0, 10);
}

/**
 * Mensagem de erro da data de retomada, ou `null` se válida.
 */
export function validateSnoozeUntil(until: string, today: string): null | string {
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
