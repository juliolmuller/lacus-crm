import { Pool as NeonPool } from '@neondatabase/serverless';
import { attachDatabasePool } from '@vercel/functions';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless';
import { drizzle as drizzlePg, type NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import { type PgDatabase } from 'drizzle-orm/pg-core';
import { Pool as PgPool } from 'pg';

import { getEnv } from '@/lib/env';

import { withExplicitSslMode } from './connection';
import * as schema from './schema';

/**
 * Neon uses the serverless driver (WebSocket, with transactions); local
 * Postgres uses node-postgres.
 */
export const isNeon = (url: string): boolean => new URL(url).hostname.endsWith('.neon.tech');

function create() {
  const url = getEnv().DATABASE_URL;
  const conn = withExplicitSslMode(url);
  const pool = isNeon(url)
    ? new NeonPool({ connectionString: conn })
    : new PgPool({ connectionString: conn });

  attachDatabasePool(pool);

  return isNeon(url)
    ? drizzleNeon(pool as NeonPool, { schema })
    : drizzlePg(pool as PgPool, { schema });
}

/**
 * Database or transaction: the services accept both (transaction() inside a
 * transaction becomes a SAVEPOINT).
 */
export type Db = PgDatabase<NodePgQueryResultHKT, typeof schema>;

const globalForDb = globalThis as unknown as { __db?: Db };

/**
 * Singleton (survives HMR in dev). Both drivers expose the same API of the
 * Drizzle.
 */
export const getDb = (): Db => (globalForDb.__db ??= create() as unknown as Db);
export { schema };
