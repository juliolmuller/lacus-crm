import { config } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

import { withExplicitSslMode } from './src/lib/db/connection';

config({ path: '.env.local' });

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/lib/db/schema/index.ts',
  out: './drizzle',
  // Migrations usam a conexão direta (sem pooler) quando existir.
  dbCredentials: {
    url: withExplicitSslMode(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || ''),
  },
});
