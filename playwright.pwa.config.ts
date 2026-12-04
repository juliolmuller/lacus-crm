import { defineConfig, devices } from '@playwright/test';

import { pointToE2eDatabase } from './tests/e2e/env';

const db = pointToE2eDatabase(); // build/server and tests use `<db>_e2e`

// PWA against the production build (the service worker only runs there). `bun run e2e:pwa`.
const port = 3101;

export default defineConfig({
  testDir: 'tests',
  workers: 1, // the tests share the same server and the same database
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'pwa', testMatch: 'pwa/**/*.spec.ts', use: devices['Desktop Chrome'] },
    // the dashboard also runs against the production build: there the first tap on mobile never lands before hydration
    { name: 'painel-desktop', testMatch: 'e2e/dashboard.spec.ts', use: devices['Desktop Chrome'] },
    { name: 'painel-mobile', testMatch: 'e2e/dashboard.spec.ts', use: devices['Pixel 7'] },
  ],
  webServer: {
    command: `bun tests/e2e/setup-db.ts && bunx next build && bunx next start --port ${port}`,
    url: `http://localhost:${port}/login`,
    reuseExistingServer: false,
    timeout: 600_000,
    env: {
      ...db,
      E2E_AUTH_BYPASS: '1',
      E2E_PROD_BUILD: '1',
      // fake values: they only unlock the production environment validation
      VERCEL_CLIENT_ID: 'e2e',
      VERCEL_CLIENT_SECRET: 'e2e',
      OWNER_VERCEL_USER_ID: 'e2e-owner',
      NEXT_PUBLIC_APP_URL: `http://localhost:${port}`,
      BETTER_AUTH_URL: `http://localhost:${port}`,
    },
  },
});
