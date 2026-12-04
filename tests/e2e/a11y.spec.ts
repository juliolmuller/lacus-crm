import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';

import { query, removeLeads, seedDeals } from './db';

// SPEC 14: axe nas rotas principais, nos dois temas. Só serious/critical reprovam.
async function scan(page: Page, include?: string): Promise<void> {
  const axe = new AxeBuilder({ page });
  const { violations } = await (include ? axe.include(include) : axe).analyze();
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');

  expect(
    bad.map(
      (v) =>
        `${v.id}: ${v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(' '))
          .join(' | ')}`,
    ),
  ).toEqual([]);
}

async function open(
  page: Page,
  theme: 'dark' | 'light',
  path: string,
  heading: string,
): Promise<void> {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
  await page.goto(`/api/e2e/login?next=${path}`);
  await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  // a troca de tema anima as cores; o axe não pode medir no meio da transição
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important}' });
}

const routes = [
  ['/', 'Início', (p: Page): Locator => p.getByTestId('kpis')],
  ['/leads', 'Leads', (p: Page): Locator => p.getByRole('table')],
  ['/funil', 'Funil', (p: Page): Locator => p.getByRole('list', { name: /^Cartões de/ }).first()],
  [
    '/lembretes',
    'Lembretes',
    (p: Page): Locator => p.getByRole('navigation', { name: 'Filtro de lembretes' }),
  ],
  ['/fila', 'Fila', (p: Page): Locator => p.getByRole('table')],
  [
    '/configuracoes',
    'Configurações',
    (p: Page): Locator => p.getByRole('heading', { name: 'Perfil', level: 2 }),
  ],
  ['/design-system', 'Design System', (p: Page): Locator => p.getByRole('heading', { level: 1 })],
] as const;

for (const [route, heading, ready] of routes) {
  for (const theme of ['light', 'dark'] as const) {
    test(`axe: ${route} no tema ${theme}`, async ({ page }) => {
      await open(page, theme, route, heading);
      await ready(page)
        .or(page.getByRole('list', { name: /^Cartões de/ }).first())
        .first()
        .waitFor();
      await scan(page);
    });
  }
}

// rotas públicas (sem sessão)
for (const [route, heading] of [
  ['/login', 'Entrar'],
  ['/~offline', 'Você está offline'],
] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`axe: ${route} no tema ${theme}`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.goto(route);
      await expect(page.getByRole('heading', { name: heading, level: 1 }).first()).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important}' });
      await scan(page);
    });
  }
}

// drawer do lead com badges de status, lembretes e interações (a dívida de contraste da fase 3)
for (const theme of ['light', 'dark'] as const) {
  test(`axe: lead com lembretes e badges no tema ${theme}`, async ({ page }) => {
    const [lead] = await seedDeals(
      [`E2E Axe ${Date.now()}${Math.floor(Math.random() * 1000)}`],
      'negotiating',
    );

    try {
      await query("update leads set contact_status = 'negotiating' where id = $1", [lead!.id]);
      await query(
        "insert into reminders (lead_id, title, due_at) values ($1, 'Atrasado', now() - interval '1 day')",
        [lead!.id],
      );
      await open(page, theme, `/leads/${lead!.id}`, lead!.name);
      await scan(page);
      await page.getByRole('tab', { name: 'Lembretes' }).click();
      await expect(page.getByTestId('reminder')).toBeVisible();
      await scan(page);
      await page.getByRole('tab', { name: /Interações/ }).click();
      await scan(page);
      await page.getByRole('tab', { name: 'Dados' }).click();
      await expect(page.getByLabel('Origem', { exact: true })).toBeVisible(); // select de origem editável
      await scan(page);
    } finally {
      await removeLeads([lead!.id]);
    }
  });

  test(`axe: funil with postponed deals shown in the ${theme} theme`, async ({ page }) => {
    const [lead] = await seedDeals(
      [`E2E Axe Adiada ${Date.now()}${Math.floor(Math.random() * 1000)}`],
      'to_diagnose',
    );

    try {
      await query(
        "update deals set snoozed_until = (now() at time zone 'America/Sao_Paulo')::date + 30, snoozed_at = now() where id = $1",
        [lead!.dealId],
      );
      await open(page, theme, '/funil?snoozed=true', 'Funil');
      await expect(page.getByText('Adiada até').first()).toBeVisible();
      await scan(page);
    } finally {
      await removeLeads([lead!.id]);
    }
  });

  test(`axe: home with a resume item in the ${theme} theme`, async ({ page }) => {
    const [lead] = await seedDeals(
      [`E2E Axe Retomada ${Date.now()}${Math.floor(Math.random() * 1000)}`],
      'to_diagnose',
    );

    try {
      await query(
        "update deals set snoozed_until = (now() at time zone 'America/Sao_Paulo')::date + 2, snoozed_at = now() where id = $1",
        [lead!.dealId],
      );
      await open(page, theme, '/?period=all', 'Início');
      await expect(page.getByTestId('resume-deal').first()).toBeVisible();
      await scan(page);
    } finally {
      await removeLeads([lead!.id]);
    }
  });

  test(`axe: menu "Mover para…" aberto no funil e no design system no tema ${theme}`, async ({
    page,
  }) => {
    const [lead] = await seedDeals(
      [`E2E Axe Menu ${Date.now()}${Math.floor(Math.random() * 1000)}`],
      'to_diagnose',
    );

    try {
      await open(page, theme, '/funil', 'Funil');
      await page.getByRole('button', { name: `Mover ${lead!.name} para…` }).click();
      await expect(page.getByRole('menu')).toBeVisible();
      await scan(page);

      await open(page, theme, '/design-system', 'Design System');
      await page
        .getByRole('button', { name: /^Mover .* para…$/ })
        .first()
        .click();
      await expect(page.getByRole('menu')).toBeVisible();
      await scan(page);
    } finally {
      await removeLeads([lead!.id]);
    }
  });

  test(`axe: novo lead (com Origem) e importação no tema ${theme}`, async ({ page }) => {
    await open(page, theme, '/leads', 'Leads');
    await page.getByRole('button', { name: 'Novo lead' }).click();
    await expect(
      page.getByRole('dialog', { name: 'Novo lead' }).getByLabel('Origem', { exact: true }),
    ).toBeVisible();
    await scan(page);
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.goto('/leads/importar');
    await page.getByLabel('Arquivo CSV').setInputFiles('tests/fixtures/leads-e2e.csv');
    await expect(page.getByLabel('Origem dos leads novos')).toBeVisible();
    await scan(page);
  });

  test(`axe: seção Automação de status no tema ${theme}`, async ({ page }) => {
    await open(page, theme, '/configuracoes', 'Configurações');
    await page.locator('#automacao').scrollIntoViewIfNeeded();
    await scan(page, 'div:has(> #automacao)');
  });

  test(`axe: editores de regra e de modelo no tema ${theme}`, async ({ page }) => {
    await open(page, theme, '/configuracoes', 'Configurações');
    for (const [id, dialog] of [
      ['followups', 'Editar regra'],
      ['modelos', 'Editar modelo'],
    ] as const) {
      await page
        .locator(`div:has(> #${id})`)
        .getByRole('button', { name: 'Editar' })
        .first()
        .click();
      await expect(page.getByRole('dialog', { name: dialog })).toBeVisible();
      await scan(page);
      await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });
}

// Collapsed sidebar (the expanded one is covered by the route scans above).
for (const theme of ['light', 'dark'] as const) {
  test(`axe: collapsed sidebar in the ${theme} theme`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'the sidebar is desktop only');

    await page.addInitScript(() => localStorage.setItem('sidebar', 'collapsed'));
    await open(page, theme, '/', 'Início');
    await expect(page.getByRole('button', { name: 'Expandir menu' })).toBeVisible();
    await scan(page, 'aside');
  });
}

// A página inteira do /design-system (todos os demos), nos dois temas.
for (const theme of ['light', 'dark'] as const) {
  test(`axe: /design-system completo no tema ${theme}`, async ({ page }) => {
    await open(page, theme, '/design-system', 'Design System');
    await scan(page);
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`axe: adiar negociação (diálogo e banner) no tema ${theme}`, async ({ page }) => {
    const [lead] = await seedDeals(
      [`E2E Axe Adiar ${Date.now()}${Math.floor(Math.random() * 1000)}`],
      'to_diagnose',
    );

    try {
      await open(page, theme, `/funil?deal=${lead!.dealId}`, 'Funil');
      await page.getByRole('button', { name: 'Adiar negociação' }).click();
      await expect(page.getByRole('dialog', { name: 'Adiar negociação' })).toBeVisible();
      await scan(page);
      await page.keyboard.press('Escape');

      await query(
        'update deals set snoozed_until = current_date + 10, snoozed_at = now() where id = $1',
        [lead!.dealId],
      );
      await page.reload();
      await expect(page.getByText(/Adiada até/)).toBeVisible();
      await scan(page);
    } finally {
      await removeLeads([lead!.id]);
    }
  });
}
