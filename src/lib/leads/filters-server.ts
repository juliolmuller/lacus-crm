import { createLoader } from 'nuqs/server';

import { type LeadFilters, leadSearchParams } from './filters';

const load = createLoader(leadSearchParams);

/**
 * SearchParams (or an equivalent object) → typed filters, with the same
 * defaults as the URL.
 */
export const parseFilters = (params: Record<string, string | string[] | undefined>): LeadFilters =>
  load(params);
