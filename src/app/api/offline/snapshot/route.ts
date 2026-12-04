import { requireOwner } from '@/lib/auth/dal';
import { getDb } from '@/lib/db';
import { offlineSnapshot } from '@/lib/services/offline';

export const dynamic = 'force-dynamic';

/**
 * Minimal JSON for offline mode. `no-store` over HTTP: only the service worker
 * guarda isto.
 */
export async function GET(): Promise<Response> {
  try {
    await requireOwner();
  } catch {
    return new Response('Não autorizado', {
      status: 401,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  return Response.json(await offlineSnapshot(getDb()), {
    headers: { 'Cache-Control': 'no-store' },
  });
}
