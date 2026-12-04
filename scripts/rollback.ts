// Reverts applied migrations: `bun run db:rollback` (last one), `bun run db:rollback 2` (two) or `bun run db:rollback all`.
// Runs drizzle/down/<tag>.down.sql and deletes the row from drizzle.__drizzle_migrations, one transaction per migration.
import { config } from 'dotenv';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';

import { withExplicitSslMode } from '../src/lib/db/connection';

config({ path: '.env.local', quiet: true });

const root = join(import.meta.dirname, '..', 'drizzle');
const journal: { entries: Array<{ tag: string; when: number }> } = JSON.parse(
  readFileSync(join(root, 'meta', '_journal.json'), 'utf8'),
);
const arg = process.argv[2] ?? '1';
const steps = arg === 'all' ? Infinity : Number(arg);

if (!(steps >= 1)) throw new Error(`Invalid argument: "${arg}" (use a number or "all")`);

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!url) throw new Error('DATABASE_URL is not set');

const client = new Client({ connectionString: withExplicitSslMode(url) });

await client.connect();

try {
  for (let done = 0; done < steps; done++) {
    const { rows } = await client.query<{ created_at: string }>(
      'SELECT created_at FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1',
    );

    if (!rows[0]) break;

    const entry = journal.entries.find((e) => e.when === Number(rows[0]!.created_at));

    if (!entry) throw new Error(`Applied migration (${rows[0].created_at}) is not in the journal`);

    const down = readFileSync(join(root, 'down', `${entry.tag}.down.sql`), 'utf8');

    await client.query('BEGIN');

    try {
      await client.query(down);
      await client.query('DELETE FROM drizzle.__drizzle_migrations WHERE created_at = $1', [
        entry.when,
      ]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    }

    console.info(`rollback: ${entry.tag}`);
  }
} finally {
  await client.end();
}
