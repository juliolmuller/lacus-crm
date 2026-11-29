import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * Migration 0006 (lead_origin) num banco descartável: migra até a 0005, semeia
 * leads com cada valor legado de `data_source`, aplica o SQL da 0006 e confere
 * o mapeamento; depois aplica o rollback e confere que a coluna e o tipo
 * sumiram e que `data_source` foi preservado. O banco tem nome único por
 * execução e só é apagado se este teste o criou.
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
 * Roda os statements numa transação, como o migrator e o `db:rollback` fazem.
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
 * Cada teste começa no esquema anterior à 0006, sem dados: assim roda sozinho,
 * em qualquer ordem e quando selecionado por nome.
 */
beforeEach(async () => {
  const { rowCount } = await client().query("select 1 from pg_type where typname = 'lead_origin'");

  if (rowCount) await down();

  await client().query('delete from leads');
  await client().query('delete from niches');
  await client().query('delete from regions');
});

/**
 * Leads legados (um por valor de `data_source`), no esquema anterior à 0006.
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
  it('mapeia os valores legados, preserva updated_at, tem rollback e preserva data_source', async () => {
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
    // o backfill não mexe em updated_at (o trigger só fica desligado durante o UPDATE)
    expect(rows.every((x) => x.updated_at.getTime() === OLD.getTime())).toBe(true);

    // o trigger voltou a valer
    await client().query("update leads set notes = 'x' where name = 'lead-0'");

    const { rows: touched } = await client().query<{ updated_at: Date }>(
      "select updated_at from leads where name = 'lead-0'",
    );

    expect(touched[0]!.updated_at.getTime()).toBeGreaterThan(OLD.getTime());

    // o enum tem exatamente as 8 chaves, na ordem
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

    // e volta a migrar sem erro
    await up();
  });

  it('a origem sobrevive a rollback + reaplicação, inclusive nos leads criados depois da promoção', async () => {
    const { n, r } = await seedLegacy();

    await up();

    const post = ['referral', 'getninjas', 'website', 'instagram', 'other', 'prospecting_manual'];

    // leads criados pelo código novo: data_source NULL e origin escolhida
    for (const o of post)
      await client().query(
        `insert into leads (name, name_normalized, niche_id, region_id, origin, updated_at)
         values ($1, $1, $2, $3, $4::lead_origin, $5)`,
        [`post-${o}`, n, r, o, OLD],
      );
    // automática pós-promoção e "não informada" pós-promoção
    await client().query(
      `insert into leads (name, name_normalized, niche_id, region_id, origin, updated_at)
       values ('post-auto', 'post-auto', $1, $2, 'prospecting_automatic', $3),
              ('post-unknown', 'post-unknown', $1, $2, 'unknown', $3)`,
      [n, r, OLD],
    );
    // lead legado (data_source preenchido) que o dono reclassificou depois
    await client().query("update leads set origin = 'instagram' where name = 'lead-2'");

    const before = await originsByName();

    await down();
    await up();

    expect(await originsByName()).toEqual(before);
    expect(before['post-referral']).toBe('referral');
    expect(before['lead-2']).toBe('instagram');

    // nem o rollback nem a reaplicação mexem em updated_at
    const { rows } = await client().query<{ updated_at: Date }>(
      "select updated_at from leads where name like 'post-%'",
    );

    expect(rows).toHaveLength(8);
    expect(rows.every((x) => x.updated_at.getTime() === OLD.getTime())).toBe(true);
  });
});
