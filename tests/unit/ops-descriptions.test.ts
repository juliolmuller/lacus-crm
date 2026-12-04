import { describe, expect, it } from 'vitest';

import { ALL_OPS } from '@/lib/api/ops';

const PORTUGUESE = /[ãõç]|\b(não|negociação|lembrete|lembretes|etapa)\b/i;

// quoted stage and status labels are data and stay in pt-BR
const stripQuoted = (text: string): string => text.replace(/"[^"]*"/g, '');

describe('ALL_OPS contract texts', () => {
  it('has unique tool names', () => {
    const names = ALL_OPS.map((o) => o.name);

    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain('crm_search_leads');
    expect(names).toContain('queue_claim_next');
  });

  it('describes every tool in English', () => {
    for (const op of ALL_OPS) {
      expect(stripQuoted(op.description), op.name).not.toMatch(PORTUGUESE);
    }
  });
});
