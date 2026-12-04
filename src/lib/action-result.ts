import { DealError } from '@/lib/services/deals';
import { LeadError } from '@/lib/services/leads';
import { ReminderError } from '@/lib/services/reminders';

/**
 * Standard return of the Server Actions: rule errors become a message; the rest
 * goes to the log.
 */
export type Result<T = object> = { error: string; ok: false } | ({ ok: true } & T);

export const fail = (e: unknown): { error: string; ok: false } => {
  if (e instanceof LeadError || e instanceof DealError || e instanceof ReminderError)
    return { ok: false, error: e.message };

  console.error(e);

  return { ok: false, error: 'Não foi possível concluir. Tente de novo.' };
};
