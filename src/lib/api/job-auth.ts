import { timingSafeEqual } from 'node:crypto';

import { getEnv } from '@/lib/env';

import { authenticate } from './rest';

/**
 * Autorização das rotas `/api/jobs/*`: `CRON_SECRET` (Vercel) ou um PAT com
 * escopo `write` (disparo externo).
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
