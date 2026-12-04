import { timingSafeEqual } from 'node:crypto';

import { getEnv } from '@/lib/env';

import { authenticate } from './rest';

/**
 * Authorization for the `/api/jobs/*` routes: `CRON_SECRET` (Vercel) or a PAT
 * with the `write` scope (external trigger).
 */
export async function jobAuthorized(req: Request): Promise<boolean> {
  // compare byte lengths: a non-ASCII header can match in characters and differ in bytes, and
  // `timingSafeEqual` throws on buffers of different lengths (a 500 instead of the PAT fallback)
  const got = Buffer.from(req.headers.get('authorization') ?? '');
  const want = Buffer.from(`Bearer ${getEnv().CRON_SECRET}`);

  if (got.length === want.length && timingSafeEqual(got, want)) return true;

  return authenticate(req, ['write']).then(
    () => true,
    () => false,
  );
}
