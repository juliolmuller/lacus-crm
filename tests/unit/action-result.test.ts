import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fail } from '@/lib/action-result';
import { DealError } from '@/lib/services/deals';
import { LeadError } from '@/lib/services/leads';
import { ReminderError } from '@/lib/services/reminders';

let cookie: string | undefined;

vi.mock('next/headers', () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) =>
        name === 'lacus-locale' && cookie !== undefined ? { name, value: cookie } : undefined,
    }),
}));

describe('domain errors', () => {
  it('carry the pt-BR text as `message` (REST and MCP forward it)', () => {
    const e = new DealError('NOT_FOUND', 'dealNotFound');

    expect(e.message).toBe('Negociação não encontrada.');
    expect(e.code).toBe('NOT_FOUND');
    expect(e.key).toBe('dealNotFound');
  });
});

describe('fail', () => {
  beforeEach(() => {
    cookie = undefined;
    vi.restoreAllMocks();
  });

  it.each([
    [new DealError('NOT_FOUND', 'dealNotFound'), 'Negociação não encontrada.', 'Deal not found.'],
    [new LeadError('NOT_FOUND', 'leadNotFound'), 'Lead não encontrado', 'Lead not found'],
    [
      new ReminderError('NOT_OPEN', 'reminderClosed'),
      'Este lembrete já foi encerrado.',
      'This reminder is already closed.',
    ],
  ])('translates a rule error by the language cookie (%s)', async (error, pt, en) => {
    expect(await fail(error)).toEqual({ ok: false, error: pt });

    cookie = 'en';

    expect(await fail(error)).toEqual({ ok: false, error: en });
  });

  it('logs anything else and returns the generic message, without leaking the text', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const boom = new Error('connection string postgres://…');

    expect(await fail(boom)).toEqual({
      ok: false,
      error: 'Não foi possível concluir. Tente de novo.',
    });

    cookie = 'en';

    expect(await fail(boom)).toEqual({ ok: false, error: 'Could not finish. Try again.' });
    expect(log).toHaveBeenCalledWith(boom);
  });
});
