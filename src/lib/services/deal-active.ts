import { sql } from 'drizzle-orm';

import { schema } from '@/lib/db';

const { deals } = schema;

/**
 * The single SQL predicate for an "active deal": not postponed, or its resume
 * date has arrived. `today` is "YYYY-MM-DD" in São Paulo, injected so tests and
 * jobs control the clock. Lives apart from the other deal services so that
 * `deals.ts` and `deal-snooze.ts` do not import each other.
 */
export const dealActiveSql = (today: string) =>
  sql`(${deals.snoozedUntil} is null or ${deals.snoozedUntil} <= ${today}::date)`;
