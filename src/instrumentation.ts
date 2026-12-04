/**
 * Only warns, never migrates nor blocks: the development database belongs to
 * the desenvolvedor.
 */
async function warnIfMigrationsPending(): Promise<void> {
  const m = await import('./lib/db/migrations');
  const status = await m.checkMigrationStatus(
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
    { timeoutMs: 2000 },
  );

  if (status.kind !== 'up-to-date') console.warn(`[db] ${m.formatMigrationStatus(status)}`);
}

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { getEnv } = await import('./lib/env');

    getEnv(); // fails early, with a clear message, if a variable is missing

    // Covers `bun run dev` and `bunx next dev` (Playwright). No await: does not delay the server start.
    if (process.env.NODE_ENV === 'development') warnIfMigrationsPending().catch(() => {});
  }
}
