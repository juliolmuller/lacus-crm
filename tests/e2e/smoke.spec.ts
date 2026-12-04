import { expect, test } from '@playwright/test';

const copyright = /© \d{4} Lacus Solutions\. Todos os direitos reservados\./;

test('login mostra logo, título e rodapé de copyright', async ({ page }) => {
  const response = await page.goto('/login');

  await expect(page).toHaveTitle('Entrar · Lacus CRM');
  await expect(page.getByText('Lacus CRM', { exact: true })).toBeVisible();
  await expect(page.getByRole('main').locator('svg').first()).toBeVisible();
  await expect(page.getByText(copyright)).toBeVisible();
  expect(response?.headers()['content-security-policy']).toContain("'nonce-");
  expect(response?.headers()['x-content-type-options']).toBe('nosniff');
});

test('sem sessão, rotas protegidas redirecionam para /login', async ({ page }) => {
  await page.goto('/leads');
  await expect(page).toHaveURL(/\/login$/);
});

test('the English protected routes redirect to /login without a session', async ({ page }) => {
  for (const path of ['/funnel', '/reminders', '/queue', '/settings', '/more', '/leads/import']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login$/);
  }
});

test('the English public pages open without a session', async ({ page }) => {
  for (const path of ['/about', '/privacy', '/terms']) {
    const response = await page.goto(path);

    expect(response?.status(), path).toBe(200);
    await expect(page, path).toHaveURL(new RegExp(`${path}$`));
  }
});

test('com o bypass, o shell renderiza e o rodapé aparece', async ({ page, isMobile }) => {
  await page.goto('/api/e2e/login');
  await expect(page).toHaveURL('/');

  const nav = page.getByRole('navigation', { name: 'Principal' });

  await expect(nav).toBeVisible();
  for (const label of isMobile
    ? ['Início', 'Leads', 'Funil', 'Lembretes', 'Mais']
    : ['Início', 'Leads', 'Funil', 'Lembretes', 'Fila']) {
    await expect(nav.getByRole('link', { name: label })).toBeVisible();
  }

  await expect(nav.getByRole('link', { name: 'Design System' })).toHaveCount(0);

  if (!isMobile) {
    await expect(nav.getByRole('link', { name: 'Configurações' })).toHaveCount(0);
    await expect(
      page
        .getByRole('navigation', { name: 'Secundária' })
        .getByRole('link', { name: 'Configurações' }),
    ).toBeVisible();
    await expect(page.locator('aside').getByRole('button', { name: 'Sair' })).toBeVisible();
  }

  if (isMobile) {
    await expect(async () => {
      await nav.getByRole('link', { name: 'Mais' }).click(); // antes da hidratação o clique pode se perder
      await expect(page).toHaveURL(/\/more$/, { timeout: 3000 });
    }).toPass();

    const main = page.getByRole('main');

    await expect(main.getByRole('link', { name: 'Fila' })).toBeVisible();
    await expect(main.getByRole('link', { name: 'Configurações' })).toBeVisible();
    await expect(main.getByRole('link', { name: 'Design System' })).toHaveCount(0);
  }

  await expect(page.getByText(copyright).locator('visible=true')).toBeVisible();
});

test('/design-system abre atrás do login e mostra a marca', async ({ page }) => {
  await page.goto('/api/e2e/login?next=/design-system');
  await expect(page.getByRole('heading', { name: 'Marca' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Botões' })).toBeVisible();
});

test('Configurações > Aparência leva ao Design System', async ({ page, isMobile }) => {
  await page.goto('/api/e2e/login?next=/settings');

  const link = page
    .locator('div:has(> #aparencia)')
    .getByRole('link', { name: 'Abrir o Design System' });

  await expect(link).toBeVisible();
  expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

  await expect(async () => {
    if (isMobile) {
      await link.click(); // antes da hidratação o clique pode se perder
    } else {
      await link.focus();
      await page.keyboard.press('Enter');
    }

    await expect(page).toHaveURL(/\/design-system$/, { timeout: 3000 });
  }).toPass();
  await expect(page.getByRole('heading', { name: 'Design System', level: 1 })).toBeVisible();
});

test('login e páginas públicas sem erros de console, sem violação de CSP e sem Web Analytics local', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const insights: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    if (request.url().includes('/_vercel/insights')) insights.push(request.url());
  });
  await page.addInitScript(() => {
    const w = window as unknown as { __cspViolations: string[] };

    w.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      w.__cspViolations.push(`${event.violatedDirective}: ${event.blockedURI}`);
    });
  });

  for (const path of ['/login', '/privacy']) {
    await page.goto(path);
    await expect(page.getByRole('main')).toBeVisible();
    // dá tempo de a hidratação e de scripts tardios rodarem antes de checar
    await page.waitForLoadState('networkidle');
    expect(
      await page.evaluate(
        () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
      ),
    ).toEqual([]);
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(insights).toEqual([]);
});

test('navegação completa de uma página interna para uma pública não leva o caminho nem a query no referrer', async ({
  page,
}) => {
  // O script do Web Analytics lê `document.referrer` por conta própria (fora do `beforeSend`),
  // então a política de referrer é o que impede que /leads/<id>?q=… chegue a um terceiro.
  await page.goto('/api/e2e/login');
  await page.goto('/leads?q=Padaria%20X');
  await expect(page).toHaveURL(/\/leads\?q=/);

  const origin = new URL(page.url()).origin;

  await page.evaluate(() => {
    // clique num <a> comum: carga completa, como o redirect de uma sessão expirada
    const link = document.createElement('a');

    link.href = '/privacy';
    document.body.append(link);
    link.click();
  });
  await expect(page).toHaveURL(/\/privacy$/);
  expect(await page.evaluate(() => document.referrer)).toBe(`${origin}/`);
});
