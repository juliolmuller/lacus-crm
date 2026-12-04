import { isDealActive } from '@/lib/funnel/deal-snooze';

import {
  addBusinessDays,
  type BusinessCalendar,
  businessDaysBetween,
  spDateTime,
  spInputValue,
  spYmd,
} from './business-days';

/**
 * New due instant of a reminder when its deal is postponed from `base` to
 * `resume` ("YYYY-MM-DD", São Paulo). Keeps the business-day offset from the
 * base and the São Paulo time of day, down to the second and millisecond (a
 * reminder created over MCP can carry them, and a shift that changes nothing
 * must return the same instant so it is not counted as moved); overdue and
 * same-day reminders (offset 0) land on the resume date itself.
 */
export function shiftDueAt(
  dueAt: Date,
  base: string,
  resume: string,
  cal?: BusinessCalendar,
): Date {
  const dueYmd = spYmd(dueAt);
  const offset = dueYmd <= base ? 0 : businessDaysBetween(base, dueYmd, cal);
  const ymd = addBusinessDays(resume, offset, cal);

  // São Paulo offsets are whole minutes, so the sub-minute part is the same in UTC
  const subMinute = ((dueAt.getTime() % 60_000) + 60_000) % 60_000;

  return new Date(spDateTime(ymd, spInputValue(dueAt).slice(11)).getTime() + subMinute);
}

/**
 * Date the open reminders' offsets are counted from: the previous resume date
 * while the deal is still postponed, else today.
 */
export function snoozeShiftBase(previousUntil: null | string, today: string): string {
  return previousUntil !== null && !isDealActive(previousUntil, today) ? previousUntil : today;
}
