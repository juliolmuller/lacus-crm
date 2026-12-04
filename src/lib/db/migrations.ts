// Single source of truth for "is the database behind the code?": used by `db:status`,
// by the development warning (instrumentation) and by the deploy migration step.
// No `server-only` and no `@/` imports, so Bun scripts and instrumentation can import it.
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Client, type ClientBase } from 'pg';
import { z } from 'zod';

import { withExplicitSslMode } from './connection';

const journalSchema = z.object({
  entries: z.array(z.object({ idx: z.number(), tag: z.string(), when: z.number() })),
});

export type JournalEntry = z.infer<typeof journalSchema>['entries'][number];

export type MigrationStatus =
  | { applied: number; kind: 'up-to-date' }
  | { kind: 'ahead'; unknown: number[] }
  | { kind: 'pending'; pending: JournalEntry[] };

export type CheckedMigrationStatus = { kind: 'unreachable'; reason: string } | MigrationStatus;

/**
 * Advisory lock key that serializes migrations between simultaneous deploys.
 */
export const MIGRATIONS_LOCK_ID = 7_283_104_592_017_361n;

/**
 * Migrations that predate the `-- lacus:manual` marker and need a manual step.
 * 0005 rewrites data and is incompatible with the previous code; editing
 * existing migrations is out of the question.
 */
export const LEGACY_MANUAL_MIGRATIONS: readonly string[] = ['0005_english_enum_values'];

const MANUAL_MARKER = /^--\s*lacus:manual\b/m;

export class MigrationLockTimeoutError extends Error {
  public constructor() {
    super('Outra migração está em andamento (lock ocupado)');
    this.name = 'MigrationLockTimeoutError';
  }
}

export class ManualMigrationError extends Error {
  public readonly tags: string[];

  public constructor(tags: string[]) {
    super(`${tags.length} migration(s) manual(is) pendente(s): ${tags.join(', ')}`);
    this.name = 'ManualMigrationError';
    this.tags = tags;
  }
}

export async function readJournal(folder = 'drizzle'): Promise<JournalEntry[]> {
  const raw = await readFile(join(folder, 'meta', '_journal.json'), 'utf8');

  return journalSchema.parse(JSON.parse(raw)).entries;
}

function ident(name: string): string {
  if (!/^[A-Z_]\w*$/i.test(name)) throw new Error(`Identificador inválido: ${name}`);

  return `"${name}"`;
}

/**
 * Mirrors drizzle: pending = journal entry newer than the last aplicada.
 */
export async function getMigrationStatus(
  client: ClientBase,
  opts: { folder?: string; schema?: string; table?: string } = {},
): Promise<MigrationStatus> {
  const { folder, schema = 'drizzle', table = '__drizzle_migrations' } = opts;
  const journal = await readJournal(folder);
  const reg = await client.query<{ found: boolean }>(
    `SELECT to_regclass(format('%I.%I', $1::text, $2::text)) IS NOT NULL AS found`,
    [schema, table],
  );
  let applied: number[] = [];

  if (reg.rows[0]?.found) {
    const { rows } = await client.query<{ created_at: string }>(
      `SELECT created_at FROM ${ident(schema)}.${ident(table)} ORDER BY created_at`,
    );

    applied = rows.map((r) => Number(r.created_at));
  }

  const last = applied.length ? Math.max(...applied) : -Infinity;
  const pending = journal.filter((e) => e.when > last);

  if (pending.length) return { kind: 'pending', pending };

  const known = new Set(journal.map((e) => e.when));
  const unknown = applied.filter((when) => !known.has(when));

  if (unknown.length) return { kind: 'ahead', unknown };

  return { kind: 'up-to-date', applied: applied.length };
}

/**
 * Safe reason to show: only the error code/message, never the URL or
 * credenciais.
 */
function safeReason(err: unknown): string {
  const e = err as { code?: unknown; message?: unknown } | null;
  const raw =
    (typeof e?.code === 'string' && e.code)
    || (typeof e?.message === 'string' && e.message)
    || 'erro desconhecido';

  return raw.replace(/\S+:\/\/\S+/g, '[url]').slice(0, 120);
}

/**
 * Opens and closes its own connection; never throws.
 */
export async function checkMigrationStatus(
  url: string | undefined,
  opts: { folder?: string; timeoutMs?: number } = {},
): Promise<CheckedMigrationStatus> {
  if (!url) return { kind: 'unreachable', reason: 'DATABASE_URL não definida' };

  const { timeoutMs = 3000, folder } = opts;

  try {
    await readJournal(folder);
  } catch (err) {
    return { kind: 'unreachable', reason: `journal de migrations ilegível: ${safeReason(err)}` };
  }

  let client: Client | undefined;

  try {
    // Construction can also throw (malformed URL), so it stays inside the try.
    client = new Client({
      connectionString: withExplicitSslMode(url),
      connectionTimeoutMillis: timeoutMs,
      query_timeout: timeoutMs,
    });
    client.on('error', () => {}); // an idle connection drop must not take the process down
    await client.connect();

    return await getMigrationStatus(client, { folder });
  } catch (err) {
    return { kind: 'unreachable', reason: safeReason(err) };
  } finally {
    await client?.end().catch(() => {});
  }
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function formatMigrationStatus(status: CheckedMigrationStatus): string {
  switch (status.kind) {
    case 'ahead':
      return `O banco tem migrations que não existem neste código (${status.unknown.join(', ')}): você está num branch mais antigo?`;
    case 'pending':
      return `${plural(status.pending.length, 'migration pendente', 'migrations pendentes')}: ${status.pending
        .map((e) => e.tag)
        .join(', ')}. Rode \`bun run db:migrate\`.`;
    case 'unreachable':
      return `Não foi possível checar as migrations (${status.reason}). Suba o Postgres com \`docker compose up -d\`.`;
    case 'up-to-date':
      return `Banco em dia (${plural(status.applied, 'migration aplicada', 'migrations aplicadas')}).`;
  }
}

/**
 * Pending tags that the deploy does not apply on its own (`-- lacus:manual`
 * marker or lista legada).
 */
export function findManualMigrations(pending: JournalEntry[], folder = 'drizzle'): string[] {
  return pending
    .filter((entry) => {
      if (LEGACY_MANUAL_MIGRATIONS.includes(entry.tag)) return true;

      try {
        return MANUAL_MARKER.test(readFileSync(join(folder, `${entry.tag}.sql`), 'utf8'));
      } catch {
        return false; // without the .sql, the migrator itself fails with a better message
      }
    })
    .map((entry) => entry.tag);
}

export async function withMigrationLock<T>(
  client: ClientBase,
  fn: () => Promise<T>,
  opts: { pollMs?: number; timeoutMs: number },
): Promise<T> {
  const { timeoutMs, pollMs = 1000 } = opts;
  const deadline = Date.now() + timeoutMs;
  const id = String(MIGRATIONS_LOCK_ID);

  for (;;) {
    const { rows } = await client.query<{ ok: boolean }>(
      'SELECT pg_try_advisory_lock($1::bigint) AS ok',
      [id],
    );

    if (rows[0]?.ok) break;

    if (Date.now() >= deadline) throw new MigrationLockTimeoutError();

    await new Promise((resolve) => setTimeout(resolve, Math.min(pollMs, deadline - Date.now())));
  }

  try {
    return await fn();
  } finally {
    await client.query('SELECT pg_advisory_unlock($1::bigint)', [id]).catch(() => {});
  }
}

export type DeployAction =
  | { action: 'error'; message: string }
  | { action: 'migrate'; url: string }
  | { action: 'skip'; reason: 'emergency' }
  | { action: 'skip'; reason: 'not-production'; vercelEnv: string | undefined };

/**
 * Decides, without touching the database, what the build's migration step does.
 * Only production migrates.
 */
export function resolveDeployAction(env: Record<string, string | undefined>): DeployAction {
  if (env.VERCEL_ENV !== 'production') {
    return { action: 'skip', reason: 'not-production', vercelEnv: env.VERCEL_ENV };
  }

  if (env.SKIP_DB_MIGRATIONS === '1') return { action: 'skip', reason: 'emergency' };

  if (!env.DATABASE_URL_UNPOOLED) {
    return {
      action: 'error',
      message:
        'DATABASE_URL_UNPOOLED é obrigatória no build de produção: a URL com pooler (PgBouncer) quebra o advisory lock das migrations.',
    };
  }

  return { action: 'migrate', url: env.DATABASE_URL_UNPOOLED };
}

/**
 * Applies the pending migrations under a lock. Returns the applied tags.
 */
export async function runMigrations(opts: {
  deploy: boolean;
  folder?: string;
  lockTimeoutMs?: number;
  url: string;
}): Promise<string[]> {
  const { url, folder = './drizzle', deploy, lockTimeoutMs = 120_000 } = opts;
  const client = new Client({ connectionString: withExplicitSslMode(url) });

  client.on('error', () => {});
  await client.connect();

  try {
    return await withMigrationLock(
      client,
      async () => {
        const before = await getMigrationStatus(client, { folder });

        if (before.kind !== 'pending') return [];

        if (deploy) {
          const manual = findManualMigrations(before.pending, folder);

          if (manual.length) throw new ManualMigrationError(manual);
        }

        const [{ drizzle }, { migrate }] = await Promise.all([
          import('drizzle-orm/node-postgres'),
          import('drizzle-orm/node-postgres/migrator'),
        ]);

        // The drizzle migrator applies all pending ones in a single transaction.
        await migrate(drizzle(client), { migrationsFolder: folder });

        const after = await getMigrationStatus(client, { folder });
        const stillPending = new Set(
          after.kind === 'pending' ? after.pending.map((e) => e.tag) : [],
        );

        return before.pending.map((e) => e.tag).filter((tag) => !stillPending.has(tag));
      },
      { timeoutMs: lockTimeoutMs },
    );
  } finally {
    await client.end().catch(() => {});
  }
}
