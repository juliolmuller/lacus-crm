import { asc } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { formatCityNeighborhood } from '@/lib/normalize';

const { niches, regions } = schema;

/**
 * Options for the selects and the region datalist.
 */
export async function getCatalog(db: Db) {
  const [n, r] = await Promise.all([
    db.select({ id: niches.id, name: niches.name }).from(niches).orderBy(asc(niches.name)),
    db.select().from(regions).orderBy(asc(regions.label)),
  ]);

  return {
    niches: n,
    regions: r.map((x) => ({ id: x.id, label: x.label, place: formatCityNeighborhood(x) })),
  };
}
