import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * Migration 0006 (lead_origin) on a throwaway database: migrates up to 0005,
 * seeds leads with each legacy `data_source` value, applies the 0006 SQL and
 * checks the mapping; then applies the rollback and checks that the column and
 * the type are gone and that `data_source` was preserved. The database has a
 * unique name per run and is only dropped if this test created it.
 */
const TAG = '0006_lead_origin';
const root = join(process.cwd(), 'drizzle');
const sqlOf = (path: string): string[] =>
  readFileSync(path, 'utf8')
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter(Boolean);

const url = new URL(process.env.DATABASE_URL!);
const scratch = `lacus_om_${process.pid}_${Date.now().toString(36)}`; // < 63 caracteres
let admin: Client | undefined;
let db: Client | undefined;
let tmp: string | undefined;
let created = false;

const LEGACY = ['google_places', 'mcp', 'manual', 'import_sheet', 'import_csv', null] as const;
const OLD = new Date('2026-01-02T03:04:05Z');

const client = (): Client => db!;

/**
 * Runs the statements in a transaction, as the migrator and `db:rollback` do.
 */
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

beforeAll(async () => {
  admin = new Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${scratch}"`);
  created = true;

  const scratchUrl = new URL(url);

  scratchUrl.pathname = `/${scratch}`;

  // migrations only up to 0005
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

const originsByName = async (): Promise<Record<string, string>> => {
  const { rows } = await client().query<{ name: string; origin: string }>(
    'select name, origin::text from leads',
  );

  return Object.fromEntries(rows.map((r) => [r.name, r.origin]));
};

/**
 * Each test starts on the schema before 0006, with no data: that way it runs
 * alone, in any order and when selected by name.
 */
beforeEach(async () => {
  const { rowCount } = await client().query("select 1 from pg_type where typname = 'lead_origin'");

  if (rowCount) await down();

  await client().query('delete from leads');
  await client().query('delete from niches');
  await client().query('delete from regions');
});

/**
 * Legacy leads (one per `data_source` value), on the schema before 0006.
 */
async function seedLegacy(): Promise<{ n: number; r: number }> {
  const { rows: n } = await client().query<{ id: number }>(
    "insert into niches (name, ticket) values ('N', 'high') returning id",
  );
  const { rows: r } = await client().query<{ id: number }>(
    "insert into regions (state, city, label) values ('PR', 'Curitiba', 'PR - Curitiba') returning id",
  );

  for (const [i, src] of LEGACY.entries())
    await client().query(
      `insert into leads (name, name_normalized, niche_id, region_id, data_source, updated_at)
       values ($1, $1, $2, $3, $4, $5)`,
      [`lead-${i}`, n[0]!.id, r[0]!.id, src, OLD],
    );

  return { n: n[0]!.id, r: r[0]!.id };
}

describe('migration 0006_lead_origin', () => {
  it('maps the legacy values, preserves updated_at, has a rollback and preserves data_source', async () => {
    await seedLegacy();

    await up();

    const { rows } = await client().query<{
      data_source: null | string;
      origin: string;
      updated_at: Date;
    }>('select data_source, origin::text, updated_at from leads order by name');

    expect(rows.map((x) => [x.data_source, x.origin])).toEqual([
      ['google_places', 'prospecting_automatic'],
      ['mcp', 'prospecting_automatic'],
      ['manual', 'unknown'],
      ['import_sheet', 'unknown'],
      ['import_csv', 'unknown'],
      [null, 'unknown'],
    ]);
    // the backfill does not touch updated_at (the trigger is only off during the UPDATE)
    expect(rows.every((x) => x.updated_at.getTime() === OLD.getTime())).toBe(true);

    // o trigger voltou a valer
    await client().query("update leads set notes = 'x' where name = 'lead-0'");

    const { rows: touched } = await client().query<{ updated_at: Date }>(
      "select updated_at from leads where name = 'lead-0'",
    );

    expect(touched[0]!.updated_at.getTime()).toBeGreaterThan(OLD.getTime());

    // the enum has exactly the 8 keys, in order
    const { rows: labels } = await client().query<{ v: string }>(
      'select unnest(enum_range(null::lead_origin))::text as v',
    );

    expect(labels.map((x) => x.v)).toEqual([
      'prospecting_automatic',
      'prospecting_manual',
      'referral',
      'getninjas',
      'website',
      'instagram',
      'other',
      'unknown',
    ]);

    // rollback: coluna e tipo somem; data_source continua
    await down();

    const cols = await client().query(
      "select 1 from information_schema.columns where table_name = 'leads' and column_name = 'origin'",
    );
    const type = await client().query("select 1 from pg_type where typname = 'lead_origin'");
    const kept = await client().query<{ data_source: null | string }>(
      'select data_source from leads order by name',
    );

    expect(cols.rowCount).toBe(0);
    expect(type.rowCount).toBe(0);
    expect(kept.rows.map((x) => x.data_source)).toEqual([...LEGACY]);

    // and migrates again without error
    await up();
  });

  it('the origin survives rollback + reapply, including on leads created after the promotion', async () => {
    const { n, r } = await seedLegacy();

    await up();

    const post = ['referral', 'getninjas', 'website', 'instagram', 'other', 'prospecting_manual'];

    // leads created by the new code: data_source NULL and a chosen origin
    for (const o of post)
      await client().query(
        `insert into leads (name, name_normalized, niche_id, region_id, origin, updated_at)
         values ($1, $1, $2, $3, $4::lead_origin, $5)`,
        [`post-${o}`, n, r, o, OLD],
      );
    // automatic after the promotion and "not informed" after the promotion
    await client().query(
      `insert into leads (name, name_normalized, niche_id, region_id, origin, updated_at)
       values ('post-auto', 'post-auto', $1, $2, 'prospecting_automatic', $3),
              ('post-unknown', 'post-unknown', $1, $2, 'unknown', $3)`,
      [n, r, OLD],
    );
    // legacy lead (data_source filled in) that the owner reclassified later
    await client().query("update leads set origin = 'instagram' where name = 'lead-2'");

    const before = await originsByName();

    await down();
    await up();

    expect(await originsByName()).toEqual(before);
    expect(before['post-referral']).toBe('referral');
    expect(before['lead-2']).toBe('instagram');

    // neither the rollback nor the reapply touch updated_at
    const { rows } = await client().query<{ updated_at: Date }>(
      "select updated_at from leads where name like 'post-%'",
    );

    expect(rows).toHaveLength(8);
    expect(rows.every((x) => x.updated_at.getTime() === OLD.getTime())).toBe(true);
  });
});
