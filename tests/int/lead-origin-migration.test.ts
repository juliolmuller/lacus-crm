import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Migration 0006 (lead_origin) num banco descartável: migra até a 0005, semeia
 * leads com cada valor legado de `data_source`, aplica o SQL da 0006 e confere
 * o mapeamento; depois aplica o rollback e confere que a coluna e o tipo
 * sumiram e que `data_source` foi preservado.
 */
const TAG = '0006_lead_origin';
const root = join(process.cwd(), 'drizzle');
const sqlOf = (path: string): string[] =>
  readFileSync(path, 'utf8')
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter(Boolean);

const url = new URL(process.env.DATABASE_URL!);
const scratch = `${url.pathname.slice(1).replace(/_test$/, '')}_origin_migration`;
let admin: Client;
let db: Client;
let tmp: string;

const LEGACY = ['google_places', 'mcp', 'manual', 'import_sheet', 'import_csv', null] as const;

beforeAll(async () => {
  admin = new Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS "${scratch}"`);
  await admin.query(`CREATE DATABASE "${scratch}"`);

  const scratchUrl = new URL(url);

  scratchUrl.pathname = `/${scratch}`;

  // migrations só até a 0005
  tmp = mkdtempSync(join(tmpdir(), 'lacus-migr-'));
  cpSync(root, tmp, { recursive: true });

  const journalPath = join(tmp, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as {
    entries: Array<{ tag: string }>;
  };

  journal.entries = journal.entries.filter((e) => e.tag < TAG);
  writeFileSync(journalPath, JSON.stringify(journal));

  const pool = new Pool({ connectionString: scratchUrl.toString() });

  await migrate(drizzle(pool), { migrationsFolder: tmp });
  await pool.end();

  db = new Client({ connectionString: scratchUrl.toString() });
  await db.connect();
});

afterAll(async () => {
  await db?.end();
  await admin?.query(`DROP DATABASE IF EXISTS "${scratch}"`);
  await admin?.end();

  if (tmp) rmSync(tmp, { recursive: true, force: true });
});

const runAll = async (statements: string[]): Promise<void> => {
  for (const s of statements) await db.query(s);
};

describe('migration 0006_lead_origin', () => {
  it('mapeia os valores legados, tem rollback e preserva data_source', async () => {
    const { rows: n } = await db.query<{ id: number }>(
      "insert into niches (name, ticket) values ('N', 'high') returning id",
    );
    const { rows: r } = await db.query<{ id: number }>(
      "insert into regions (state, city, label) values ('PR', 'Curitiba', 'PR - Curitiba') returning id",
    );

    for (const [i, src] of LEGACY.entries())
      await db.query(
        'insert into leads (name, name_normalized, niche_id, region_id, data_source) values ($1, $1, $2, $3, $4)',
        [`lead-${i}`, n[0]!.id, r[0]!.id, src],
      );

    await runAll(sqlOf(join(root, `${TAG}.sql`)));

    const { rows } = await db.query<{ data_source: null | string; origin: string }>(
      'select data_source, origin::text from leads order by name',
    );

    expect(rows.map((x) => [x.data_source, x.origin])).toEqual([
      ['google_places', 'prospecting_automatic'],
      ['mcp', 'prospecting_automatic'],
      ['manual', 'unknown'],
      ['import_sheet', 'unknown'],
      ['import_csv', 'unknown'],
      [null, 'unknown'],
    ]);

    // o enum tem exatamente as 8 chaves, na ordem
    const { rows: labels } = await db.query<{ v: string }>(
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
    await runAll(sqlOf(join(root, 'down', `${TAG}.down.sql`)));

    const cols = await db.query(
      "select 1 from information_schema.columns where table_name = 'leads' and column_name = 'origin'",
    );
    const type = await db.query("select 1 from pg_type where typname = 'lead_origin'");
    const kept = await db.query<{ data_source: null | string }>(
      'select data_source from leads order by name',
    );

    expect(cols.rowCount).toBe(0);
    expect(type.rowCount).toBe(0);
    expect(kept.rows.map((x) => x.data_source)).toEqual([...LEGACY]);

    // e volta a migrar sem erro
    await runAll(sqlOf(join(root, `${TAG}.sql`)));
  });
});
