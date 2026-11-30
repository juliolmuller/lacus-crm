import { defineConfig, devices } from '@playwright/test';

import { pointToE2eDatabase } from './tests/e2e/env';

const db = pointToE2eDatabase(); // servidor e testes usam `<banco>_e2e`, nunca o de desenvolvimento

const port = 3100;
const settingsSpec = /configuracoes\.spec\.ts$/;
const effectsSpec = /confirmar-efeitos\.spec\.ts$/;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 2, // o dev server compila sob demanda: mais workers só trazem timeouts
  globalSetup: './tests/e2e/warmup.ts',
  timeout: 120_000, // máquina de dev carregada: o 1º page.goto do navegador chega a levar 25 s
  retries: 1, // a 1ª compilação do dev server pode recarregar a página no meio do teste
  expect: { timeout: 30_000 }, // 1ª chamada de cada Server Action compila no dev server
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
      // muda configurações globais (padrões que outros specs assumem): roda só no fim, sozinho
      name: 'settings',
      use: { ...devices['Desktop Chrome'] },
      testMatch: settingsSpec,
      dependencies: ['desktop', 'mobile'],
    },
    {
      // também muda a automação global: espera o projeto `settings` para os dois não se atropelarem
      name: 'effects',
      use: { ...devices['Desktop Chrome'] },
      testMatch: effectsSpec,
      dependencies: ['settings'],
    },
  ],
  webServer: {
    command: `bun tests/e2e/setup-db.ts && bunx next dev --port ${port}`,
    url: `http://localhost:${port}/login`,
    reuseExistingServer: false, // um servidor já aberto apontaria para o banco de desenvolvimento
    timeout: 240_000, // recria o banco e2e, semeia e sobe o dev server (lento no WSL)
    env: {
      ...db,
      E2E_AUTH_BYPASS: '1',
      NEXT_PUBLIC_APP_URL: `http://localhost:${port}`,
      BETTER_AUTH_URL: `http://localhost:${port}`,
    },
  },
});
