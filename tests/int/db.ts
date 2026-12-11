import { config } from 'dotenv';
import { TransactionRollbackError } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll } from 'vitest';

import { type Db } from '@/lib/db';
import * as schema from '@/lib/db/schema';

config({ path: '.env.local', quiet: true });

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
const db = drizzle(pool, { schema }) as unknown as Db;

afterAll(() => pool.end());

/**
 * Each test runs in a rolled-back transaction; the services open SAVEPOINTs
 * inside dela.
 */
export async function inTx(fn: (tx: Db) => Promise<void>): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await fn(tx as unknown as Db);
      tx.rollback();
    });
  } catch (e) {
    if (!(e instanceof TransactionRollbackError)) throw e;
  }
}
export { schema };

const FUNNEL = [
  ['to_diagnose', 1, 'to_contact'],
  ['to_contact', 2, 'to_contact'],
  ['contacted', 3, 'contacted'],
  ['talking', 4, 'replied'],
  ['negotiating', 5, 'negotiating'],
  ['won', 6, 'client'],
  ['lost', 7, 'lost'],
] as const;

/**
 * Inserts the default funnel stages (the test database starts without seed
 * data).
 */
export async function seedStages(tx: Db) {
  return tx
    .insert(schema.dealStages)
    .values(
      FUNNEL.map(([key, sort, leadStatus]) => ({
        key,
        name: key,
        sort,
        leadStatus,
        color: 'stage-1',
        isWon: key === 'won',
        isLost: key === 'lost',
        defaultProbability: 10,
      })),
    )
    .returning();
}
