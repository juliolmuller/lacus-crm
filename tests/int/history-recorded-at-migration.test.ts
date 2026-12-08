import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Migration 0010 (history_recorded_at) on a throwaway database: migrates up to
 * 0009, seeds an interaction and a reminder, applies the 0010 SQL and checks
 * that no existing row is flagged; then applies the rollback and checks that
 * both columns are gone and the rows are intact. The database has a unique name
 * per run and is only dropped if this test created it.
 */
const TAG = '0010_history_recorded_at';
const root = join(process.cwd(), 'drizzle');
const sqlOf = (path: string): string[] =>
  readFileSync(path, 'utf8')
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter(Boolean);

const url = new URL(process.env.DATABASE_URL!);
const scratch = `lacus_hr_${process.pid}_${Date.now().toString(36)}`; // < 63 characters
let admin: Client | undefined;
let db: Client | undefined;
let tmp: string | undefined;
let created = false;

const client = (): Client => db!;
const runAll = async (statements: string[]): Promise<void> => {
  await client().query('BEGIN');

  try {
    for (const s of statements) await client().query(s);

    await client().query('COMMIT');
  } catch (e) {
    await client().query('ROLLBACK');
    throw e;
  }
};
const hasColumn = async (table: string): Promise<boolean> =>
  Boolean(
    (
      await client().query(
        "select 1 from information_schema.columns where table_name = $1 and column_name = 'recorded_at'",
        [table],
      )
    ).rowCount,
  );

beforeAll(async () => {
  admin = new Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${scratch}"`);
  created = true;

  const scratchUrl = new URL(url);

  scratchUrl.pathname = `/${scratch}`;

  // migrations only up to 0009
  tmp = mkdtempSync(join(tmpdir(), 'lacus-migr-'));
  cpSync(root, tmp, { recursive: true });

  const journalPath = join(tmp, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as {
    entries: Array<{ tag: string }>;
  };

  journal.entries = journal.entries.filter((e) => e.tag < TAG);
  writeFileSync(journalPath, JSON.stringify(journal));

  const pool = new Pool({ connectionString: scratchUrl.toString() });

  try {
    await migrate(drizzle(pool), { migrationsFolder: tmp });
  } finally {
    await pool.end();
  }

  db = new Client({ connectionString: scratchUrl.toString() });
  await db.connect();
});

afterAll(async () => {
  try {
    await db?.end();

    if (created) await admin?.query(`DROP DATABASE IF EXISTS "${scratch}"`);
  } finally {
    await admin?.end();

    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
});

describe('migration 0010_history_recorded_at', () => {
  it('adds nullable columns that flag no existing row, and rolls back', async () => {
    const { rows: n } = await client().query<{ id: number }>(
      "insert into niches (name, ticket) values ('N', 'high') returning id",
    );
    const { rows: r } = await client().query<{ id: number }>(
      "insert into regions (state, city, label) values ('PR', 'Curitiba', 'PR - Curitiba') returning id",
    );
    const { rows: l } = await client().query<{ id: string }>(
      "insert into leads (name, name_normalized, niche_id, region_id) values ('L', 'l', $1, $2) returning id",
      [n[0]!.id, r[0]!.id],
    );
    const leadId = l[0]!.id;

    await client().query(
      `insert into interactions (lead_id, type, direction, summary, occurred_at)
       values ($1, 'note', 'internal', 'old', now() - interval '30 days')`,
      [leadId],
    );
    await client().query(
      `insert into reminders (lead_id, title, due_at, status, completed_at)
       values ($1, 'old', now() - interval '30 days', 'done', now() - interval '29 days')`,
      [leadId],
    );

    expect(await hasColumn('interactions')).toBe(false);
    expect(await hasColumn('reminders')).toBe(false);

    await runAll(sqlOf(join(root, `${TAG}.sql`)));

    expect(await hasColumn('interactions')).toBe(true);
    expect(await hasColumn('reminders')).toBe(true);

    const flagged = await client().query(
      `select (select count(*) from interactions where recorded_at is not null) as i,
              (select count(*) from reminders where recorded_at is not null) as r`,
    );

    expect(flagged.rows[0]).toEqual({ i: '0', r: '0' });

    await runAll(sqlOf(join(root, 'down', `${TAG}.down.sql`)));

    expect(await hasColumn('interactions')).toBe(false);
    expect(await hasColumn('reminders')).toBe(false);

    const kept = await client().query(
      `select (select count(*) from interactions) as i, (select count(*) from reminders) as r`,
    );

    expect(kept.rows[0]).toEqual({ i: '1', r: '1' });
  });
});
