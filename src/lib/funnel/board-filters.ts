import { createLoader, parseAsBoolean } from 'nuqs/server';

/**
 * Funnel board filters in the URL: the client (nuqs) and the server
 * (createLoader) share the same definition. `?snoozed=true` shows the postponed
 * deals.
 */
export const boardSearchParams = {
  snoozed: parseAsBoolean.withDefault(false),
};

const load = createLoader(boardSearchParams);

export function parseBoardFilters(params: Record<string, string | string[] | undefined>): {
  includeSnoozed: boolean;
} {
  return { includeSnoozed: load(params).snoozed };
}
