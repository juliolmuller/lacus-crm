import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const requireOwner = vi.fn();
const set = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: () => Promise.resolve({ get: () => undefined, set }) }));
vi.mock('@/lib/auth/dal', () => ({ requireOwner }));
vi.mock('@/lib/db', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  getDb: () => ({}),
}));
vi.mock('@/lib/env', () => ({ getEnv: () => ({}) }));
vi.mock('@/lib/google/context', () => ({}));
vi.mock('@/lib/google/oauth', () => ({}));
vi.mock('@/lib/services/calendar-sync', () => ({}));

const { setLocaleAction } = await import('@/app/(app)/settings/actions');

describe('setLocaleAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireOwner.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('stores the language for 400 days in a cookie the page can read', async () => {
    expect(await setLocaleAction('en')).toEqual({ ok: true });
    expect(requireOwner).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith('lacus-locale', 'en', {
      path: '/',
      sameSite: 'lax',
      secure: false,
      httpOnly: false,
      maxAge: 34_560_000,
    });
  });

  it('marks the cookie Secure in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await setLocaleAction('pt-BR');
    expect(set).toHaveBeenCalledWith(
      'lacus-locale',
      'pt-BR',
      expect.objectContaining({ secure: true }),
    );
  });

  it.each(['EN', 'fr', '', null, { locale: 'en' }])('rejects %j without storing it', async (v) => {
    expect((await setLocaleAction(v)).ok).toBe(false);
    expect(set).not.toHaveBeenCalled();
  });

  it('does not store anything when the owner is not authenticated', async () => {
    requireOwner.mockRejectedValue(new Error('unauthorized'));
    await expect(setLocaleAction('en')).rejects.toThrow('unauthorized');
    expect(set).not.toHaveBeenCalled();
  });
});
