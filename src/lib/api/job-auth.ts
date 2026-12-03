import { timingSafeEqual } from 'node:crypto';

import { getEnv } from '@/lib/env';

import { authenticate } from './rest';

/**
 * Authorization for the `/api/jobs/*` routes: `CRON_SECRET` (Vercel) or a PAT
 * with the `write` scope (external trigger).
 */
export async function jobAuthorized(req: Request): Promise<boolean> {
  const got = req.headers.get('authorization') ?? '';
  const want = `Bearer ${getEnv().CRON_SECRET}`;

  if (got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want)))
    return true;

  return authenticate(req, ['write']).then(
    () => true,
    () => false,
  );
}
