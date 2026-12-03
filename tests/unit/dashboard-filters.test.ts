import { describe, expect, it } from 'vitest';

import { parseDashboardFilters } from '@/lib/dashboard/filters';

describe('parseDashboardFilters: includeSnoozed', () => {
  it('defaults to false when missing', () => {
    expect(parseDashboardFilters({}).includeSnoozed).toBe(false);
  });

  it('reads true and false from the URL', () => {
    expect(parseDashboardFilters({ includeSnoozed: 'true' }).includeSnoozed).toBe(true);
    expect(parseDashboardFilters({ includeSnoozed: 'false' }).includeSnoozed).toBe(false);
  });

  it('falls back to false on garbage', () => {
    expect(parseDashboardFilters({ includeSnoozed: 'maybe' }).includeSnoozed).toBe(false);
  });
});
