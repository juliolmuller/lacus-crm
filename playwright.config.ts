import { defineConfig, devices } from '@playwright/test';

import { pointToE2eDatabase } from './tests/e2e/env';

const db = pointToE2eDatabase(); // server and tests use `<db>_e2e`, never the development database

const port = 3100;
const settingsSpec = /configuracoes\.spec\.ts$/;
const effectsSpec = /confirmar-efeitos\.spec\.ts$/;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 2, // the dev server compiles on demand: more workers only bring timeouts
  globalSetup: './tests/e2e/warmup.ts',
  timeout: 120_000, // loaded dev machine: the browser's first page.goto can take 25 s
  retries: 1, // the dev server's first compilation can reload the page mid-test
  expect: { timeout: 30_000 }, // the first call of each Server Action compiles on the dev server
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: [settingsSpec, effectsSpec],
    },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: [settingsSpec, effectsSpec] },
    {
      // changes global settings (defaults other specs rely on): runs last, alone
      name: 'settings',
      use: { ...devices['Desktop Chrome'] },
      testMatch: settingsSpec,
      dependencies: ['desktop', 'mobile'],
    },
    {
      // also changes global automation: waits for the `settings` project so the two do not collide
      name: 'effects',
      use: { ...devices['Desktop Chrome'] },
      testMatch: effectsSpec,
      dependencies: ['settings'],
    },
  ],
  webServer: {
    command: `bun tests/e2e/setup-db.ts && bunx next dev --port ${port}`,
    url: `http://localhost:${port}/login`,
    reuseExistingServer: false, // an already running server would point to the development database
    timeout: 240_000, // recreates the e2e database, seeds it and starts the dev server (slow on WSL)
    env: {
      ...db,
      E2E_AUTH_BYPASS: '1',
      NEXT_PUBLIC_APP_URL: `http://localhost:${port}`,
      BETTER_AUTH_URL: `http://localhost:${port}`,
    },
  },
});
