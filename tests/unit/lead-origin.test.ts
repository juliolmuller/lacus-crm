import { describe, expect, it } from 'vitest';

import { leadOrigin } from '@/lib/db/schema/enums';
import { leadOrigins, originLabel } from '@/lib/leads/labels';

describe('lead_origin', () => {
  it('o enum do banco e a lista de chaves são idênticos, na mesma ordem', () => {
    expect([...leadOrigin.enumValues]).toEqual([...leadOrigins]);
  });
  it('toda chave tem rótulo pt-BR único', () => {
    expect(Object.keys(originLabel)).toEqual([...leadOrigins]);

    const labels = Object.values(originLabel);

    expect(labels.every(Boolean)).toBe(true);
    expect(new Set(labels).size).toBe(labels.length);
  });
});
