import { z } from 'zod';

/**
 * Tolerance for history dates (docs/DECISIONS.md "Backdated history entries"):
 * an entry is backdated only when its date is more than this far in the past,
 * and a date is rejected as "in the future" only when it is more than this far
 * ahead, so clock skew in either direction is never flagged.
 */
export const BACKDATE_TOLERANCE_MS = 5 * 60_000;

/**
 * Earliest accepted instant: year 1 (UTC). Earlier values overflow what
 * PostgreSQL stores, so they are refused at the boundary instead of failing in
 * the database.
 */
const EARLIEST_MS = Date.parse('0001-01-01T00:00:00Z');

/**
 * Whether the entry date is far enough behind `now` to count as backdated.
 */
export const isBackdated = (at: Date, now: Date): boolean =>
  now.getTime() - at.getTime() > BACKDATE_TOLERANCE_MS;

/**
 * Real recording time to store next to a backdated entry, or `null` when the
 * entry is not backdated. Imports are never marked.
 */
export const recordedAtFor = (at: Date, now: Date, createdBy?: string): Date | null =>
  createdBy !== 'import' && isBackdated(at, now) ? now : null;

/**
 * ISO 8601 date with offset for a history entry; cannot be in the future
 * (beyond the tolerance).
 */
export const historyDate = z.iso
  .datetime({ offset: true })
  .refine((v) => Date.parse(v) >= EARLIEST_MS, { message: 'Date is out of range' })
  .refine((v) => Date.parse(v) - Date.now() <= BACKDATE_TOLERANCE_MS, {
    message: 'Date cannot be in the future',
  })
  .describe('ISO 8601 date and time with offset; cannot be in the future');
