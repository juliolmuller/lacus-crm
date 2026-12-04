import { describe, expect, it } from 'vitest';

import { leadOrigin } from '@/lib/db/schema/enums';
import { leadOrigins, originLabel } from '@/lib/leads/labels';

describe('lead_origin', () => {
  it('the database enum and the key list are identical, in the same order', () => {
    expect([...leadOrigin.enumValues]).toEqual([...leadOrigins]);
  });
  it('every key has a unique pt-BR label', () => {
    expect(Object.keys(originLabel)).toEqual([...leadOrigins]);

    const labels = Object.values(originLabel);

    expect(labels.every(Boolean)).toBe(true);
    expect(new Set(labels).size).toBe(labels.length);
  });
});
