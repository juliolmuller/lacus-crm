import { requireOwner } from '@/lib/auth/dal';
import { getDb } from '@/lib/db';
import { getMessages } from '@/lib/i18n/server';
import { parseFilters } from '@/lib/leads/filters-server';
import { exportLeadsCsv } from '@/lib/services/export';

export const dynamic = 'force-dynamic';

/**
 * CSV of the leads (40 headers, BOM) with the screen filters. `?sep=,` replaces
 * the default `;`.
 */
export async function GET(req: Request): Promise<Response> {
  try {
    await requireOwner();
  } catch {
    return new Response((await getMessages()).errors.unauthorized, { status: 401 });
  }

  const url = new URL(req.url);
  const filters = parseFilters(Object.fromEntries(url.searchParams));
  const csv = await exportLeadsCsv(
    getDb(),
    filters,
    url.searchParams.get('sep') === ',' ? ',' : ';',
  );
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(),
  );

  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="leads-${day}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
