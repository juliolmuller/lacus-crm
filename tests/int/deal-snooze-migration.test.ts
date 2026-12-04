import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Migration 0007 (deal_snooze) on a throwaway database: migrates up to 0006,
 * seeds a deal, applies 0007, the rollback and 0007 again.
 */
const TAG = '0007_deal_snooze';
const root = join(process.cwd(), 'drizzle');
const sqlOf = (path: string): string[] =>
  readFileSync(path, 'utf8')
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter(Boolean);

const url = new URL(process.env.DATABASE_URL!);
const scratch = `lacus_ds_${process.pid}_${Date.now().toString(36)}`;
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
const up = (): Promise<void> => runAll(sqlOf(join(root, `${TAG}.sql`)));
const down = (): Promise<void> => runAll(sqlOf(join(root, 'down', `${TAG}.down.sql`)));
const hasColumn = async (name: string): Promise<boolean> =>
  (
    await client().query(
      "select 1 from information_schema.columns where table_name = 'deals' and column_name = $1",
      [name],
    )
  ).rowCount === 1;

beforeAll(async () => {
  admin = new Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${scratch}"`);
  created = true;

  const scratchUrl = new URL(url);

  scratchUrl.pathname = `/${scratch}`;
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

describe('migration 0007_deal_snooze', () => {
  it('adds the columns and the CHECK, has a rollback and reapplies', async () => {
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
    const { rows: s } = await client().query<{ id: number }>(
      "insert into deal_stages (key, name, color, sort) values ('s', 'S', 'stage-1', 1) returning id",
    );

    await client().query(
      "insert into deals (lead_id, stage_id, title, position) values ($1, $2, 'D', 'a0')",
      [l[0]!.id, s[0]!.id],
    );

    expect(await hasColumn('snoozed_until')).toBe(false);
    await up();
    expect(await hasColumn('snoozed_until')).toBe(true);
    expect(await hasColumn('snoozed_at')).toBe(true);

    const { rows } = await client().query<{
      snoozed_at: Date | null;
      snoozed_until: null | string;
    }>('select snoozed_until, snoozed_at from deals');

    expect(rows).toEqual([{ snoozed_until: null, snoozed_at: null }]);
    await expect(
      client().query("update deals set snoozed_until = '2027-01-01'"),
    ).rejects.toMatchObject({ code: '23514' });

    await down();
    expect(await hasColumn('snoozed_until')).toBe(false);
    expect(await hasColumn('snoozed_at')).toBe(false);
    expect(
      (
        await client().query(
          "select 1 from pg_constraint where conname = 'deals_snooze_consistency_chk'",
        )
      ).rowCount,
    ).toBe(0);
    expect((await client().query('select 1 from deals')).rowCount).toBe(1);

    await up();
    expect(await hasColumn('snoozed_until')).toBe(true);
  });
});
