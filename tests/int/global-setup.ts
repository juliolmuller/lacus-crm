import { config } from 'dotenv';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, Pool } from 'pg';

/**
 * Integration tests run in their own database (`<name>_test`), created and
 * migrated here. That way the development database, with the real imported
 * data, is never touched.
 */
export default async function setup(): Promise<void> {
  config({ path: '.env.local', quiet: true });

  const base = process.env.DATABASE_URL;

  if (!base) throw new Error('DATABASE_URL ausente (veja .env.example)');

  const url = new URL(base);
  const name = `${url.pathname.slice(1).replace(/_test$/, '')}_test`;
  const admin = new Client({ connectionString: base });

  await admin.connect();

  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);

  if (!exists.rowCount) await admin.query(`CREATE DATABASE "${name}"`);

  await admin.end();
  url.pathname = `/${name}`;
  process.env.DATABASE_URL = url.toString(); // the workers inherit it

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  await migrate(drizzle(pool), { migrationsFolder: './drizzle' });
  await pool.end();
}
