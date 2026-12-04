// Shows whether the database is behind the migrations in the repository: `bun run db:status [--quiet] [--strict]`.
// --quiet: silent when up to date. --strict: exits with 1 when migrations are pending or the database is unreachable.
import { config } from 'dotenv';

import { checkMigrationStatus, formatMigrationStatus } from '../src/lib/db/migrations';

config({ path: '.env.local', quiet: true });

const quiet = process.argv.includes('--quiet');
const strict = process.argv.includes('--strict');
const status = await checkMigrationStatus(
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
);

if (status.kind === 'up-to-date') {
  if (!quiet) console.info(formatMigrationStatus(status));
} else {
  console.warn(`⚠ ${formatMigrationStatus(status)}`);
}

if (strict && (status.kind === 'pending' || status.kind === 'unreachable')) process.exitCode = 1;
