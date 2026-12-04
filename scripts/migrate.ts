// Applies pending migrations: `bun run db:migrate` (by hand) and `bun scripts/migrate.ts --deploy` (production build).
// With `--deploy` it only migrates when VERCEL_ENV=production, never applies a manual migration (`-- lacus:manual`) and fails the build on any error.
// The drizzle migrator applies all pending migrations in a single transaction: if one fails, none is applied.
import { config } from 'dotenv';

import {
  ManualMigrationError,
  MigrationLockTimeoutError,
  resolveDeployAction,
  runMigrations,
} from '../src/lib/db/migrations';

// dotenv never overrides variables that are already set, so the commands in docs/DEPLOY.md keep working.
config({ path: '.env.local', quiet: true });

const deploy = process.argv.includes('--deploy');
const lockTimeoutMs = Number(process.env.MIGRATIONS_LOCK_TIMEOUT_MS) || undefined;

function fail(message: string): void {
  console.error(message);
  process.exitCode = 1;
}

async function main(): Promise<void> {
  let url: string | undefined;

  if (deploy) {
    const decision = resolveDeployAction(process.env);

    if (decision.action === 'skip') {
      console.info(
        decision.reason === 'emergency'
          ? 'WARNING: migrations skipped by SKIP_DB_MIGRATIONS. Remove the variable after the emergency deploy.'
          : `Migrations not applied: VERCEL_ENV=${decision.vercelEnv ?? '(empty)'} (only production migrates)`,
      );

      return;
    }

    if (decision.action === 'error') return fail(decision.message);

    url = decision.url;
  } else {
    url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

    if (!url) return fail('DATABASE_URL is not set (see .env.example)');
  }

  try {
    const applied = await runMigrations({ url, deploy, lockTimeoutMs });

    if (!applied.length) console.info('No pending migrations.');

    for (const tag of applied) console.info(`migrate: ${tag}`);
  } catch (err) {
    if (err instanceof ManualMigrationError) {
      return fail(
        [
          `Build stopped: ${err.tags.length} pending manual migration(s): ${err.tags.join(', ')}.`,
          'Nothing was applied. They rewrite data or break the current code, so they need a manual step:',
          '  1. Create a backup branch in Neon (docs/DEPLOY.md, step 3).',
          '  2. Run `bun run db:migrate` on your machine, with DATABASE_URL_UNPOOLED pointing to the production database.',
          '  3. Redeploy: it will find nothing pending.',
        ].join('\n'),
      );
    }

    const message =
      err instanceof MigrationLockTimeoutError
        ? err.message
        : // pg/drizzle messages do not carry the connection URL; still, keep only the first line.
          (err instanceof Error ? err.message : String(err)).split('\n')[0];

    fail(
      `Failed to apply migrations: ${message}. Migrations run in a single transaction, so a failure before the commit applies none of them; if the connection dropped near the end, check the state with \`bun run db:status\`.${deploy ? ' Deploy stopped.' : ''}`,
    );
  }
}

await main();
