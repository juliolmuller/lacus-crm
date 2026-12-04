import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });

/**
 * Dedicated e2e database: `<db>_e2e`, recreated on every run. Never the
 * desenvolvimento.
 */
export function e2eDatabaseUrl(base = process.env.DATABASE_URL): string {
  if (!base) throw new Error('DATABASE_URL ausente (veja .env.example)');

  const url = new URL(base);

  url.pathname = `/${url.pathname.slice(1).replace(/_e2e$/, '')}_e2e`;

  return url.toString();
}

/**
 * Points this process (and the workers and servers that inherit it) to the e2e.
 */
export function pointToE2eDatabase(): { DATABASE_URL: string; DATABASE_URL_UNPOOLED: string } {
  const url = e2eDatabaseUrl();
  process.env.DATABASE_URL = url;
  process.env.DATABASE_URL_UNPOOLED = url;

  return { DATABASE_URL: url, DATABASE_URL_UNPOOLED: url };
}
