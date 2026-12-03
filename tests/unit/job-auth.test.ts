import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authenticate } = vi.hoisted(() => ({ authenticate: vi.fn() }));

vi.mock('@/lib/env', () => ({ getEnv: () => ({ CRON_SECRET: 'abc' }) }));
vi.mock('@/lib/api/rest', () => ({ authenticate }));

const { jobAuthorized } = await import('@/lib/api/job-auth');
const req = (authorization?: string): Request =>
  new Request('http://localhost/api/jobs/x', {
    headers: authorization === undefined ? {} : { authorization },
  });

describe('jobAuthorized', () => {
  beforeEach(() => {
    authenticate.mockReset();
    authenticate.mockRejectedValue(new Error('unauthorized'));
  });

  it('accepts CRON_SECRET without asking for a PAT', async () => {
    expect(await jobAuthorized(req('Bearer abc'))).toBe(true);
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('falls back to a PAT with the write scope', async () => {
    authenticate.mockResolvedValue({});

    expect(await jobAuthorized(req('Bearer lcs_pat'))).toBe(true);
    expect(authenticate).toHaveBeenCalledWith(expect.any(Request), ['write']);
  });

  it('refuses a wrong secret and a missing header', async () => {
    expect(await jobAuthorized(req('Bearer abd'))).toBe(false);
    expect(await jobAuthorized(req())).toBe(false);
  });

  it('does not throw when the header has the same character length but more bytes', async () => {
    // "é" is one character and two bytes, so the lengths match as strings but not as buffers
    expect(await jobAuthorized(req('Bearer ébc'))).toBe(false);
    expect(authenticate).toHaveBeenCalled();
  });
});
