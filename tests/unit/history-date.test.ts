import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BACKDATE_TOLERANCE_MS, historyDate, isBackdated, recordedAtFor } from '@/lib/history-date';

const now = new Date('2026-12-07T15:00:00Z');
const ago = (ms: number): Date => new Date(now.getTime() - ms);

describe('isBackdated', () => {
  it('is false up to the tolerance and true beyond it', () => {
    expect(isBackdated(ago(0), now)).toBe(false);
    expect(isBackdated(ago(BACKDATE_TOLERANCE_MS), now)).toBe(false);
    expect(isBackdated(ago(BACKDATE_TOLERANCE_MS + 1), now)).toBe(true);
  });

  it('is false for a future date', () => {
    expect(isBackdated(new Date(now.getTime() + 3_600_000), now)).toBe(false);
  });
});

describe('recordedAtFor', () => {
  it('returns now when backdated, null otherwise', () => {
    expect(recordedAtFor(ago(2 * 3_600_000), now)).toEqual(now);
    expect(recordedAtFor(ago(60_000), now)).toBeNull();
  });

  it('never marks imports', () => {
    expect(recordedAtFor(ago(2 * 3_600_000), now, 'import')).toBeNull();
    expect(recordedAtFor(ago(2 * 3_600_000), now, 'mcp')).toEqual(now);
  });
});

describe('historyDate', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const iso = (ms: number): string => new Date(now.getTime() + ms).toISOString();

  it('accepts a past date, now and a little ahead (clock skew)', () => {
    expect(historyDate.safeParse(iso(-86_400_000)).success).toBe(true);
    expect(historyDate.safeParse(iso(0)).success).toBe(true);
    expect(historyDate.safeParse(iso(4 * 60_000)).success).toBe(true);
  });

  it('rejects a date more than the tolerance in the future', () => {
    const r = historyDate.safeParse(iso(6 * 60_000));

    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('Date cannot be in the future');
  });

  it('rejects an instant before year 1 UTC, even when written with an offset', () => {
    expect(historyDate.safeParse('0001-01-01T00:00:00+01:00').success).toBe(false);
    expect(historyDate.safeParse('0000-06-01T00:00:00Z').success).toBe(false);
    expect(historyDate.safeParse('0001-01-01T00:00:00Z').success).toBe(true);
  });

  it('rejects a date without an offset', () => {
    expect(historyDate.safeParse('2026-12-01T14:30:00').success).toBe(false);
    expect(historyDate.safeParse('2026-12-01T14:30:00-03:00').success).toBe(true);
  });
});
