import { expect, type Locator, test } from '@playwright/test';

const copyright = /© \d{4} Lacus Solutions\. Todos os direitos reservados\./;

test('login shows the logo, title and copyright footer', async ({ page }) => {
  const response = await page.goto('/login');

  await expect(page).toHaveTitle('Entrar · Lacus CRM');
  await expect(page.getByText('Lacus CRM', { exact: true })).toBeVisible();
  await expect(page.getByRole('main').locator('svg').first()).toBeVisible();
  await expect(page.getByText(copyright)).toBeVisible();
  expect(response?.headers()['content-security-policy']).toContain("'nonce-");
  expect(response?.headers()['x-content-type-options']).toBe('nosniff');
});

test('without a session, protected routes redirect to /login', async ({ page }) => {
  await page.goto('/leads');
  await expect(page).toHaveURL(/\/login$/);
});

test('the English protected routes redirect to /login without a session', async ({ page }) => {
  for (const path of [
    '/funnel',
    '/calendar',
    '/automation',
    '/settings',
    '/more',
    '/leads/import',
  ]) {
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

test('with the bypass, the shell renders and the footer shows', async ({ page, isMobile }) => {
  await page.goto('/api/e2e/login');
  await expect(page).toHaveURL('/');

  const nav = page.getByRole('navigation', { name: 'Principal' });

  await expect(nav).toBeVisible();

  // the visible links, in order (the bottom bar on mobile, the sidebar on desktop)
  await expect(nav.getByRole('link')).toHaveText(
    isMobile
      ? ['Resumo', 'Funil', 'Leads', 'Calendário', 'Mais']
      : ['Resumo', 'Funil', 'Leads', 'Calendário', 'Automação'],
  );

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
      await nav.getByRole('link', { name: 'Mais' }).click(); // before hydration the click may be lost
      await expect(page).toHaveURL(/\/more$/, { timeout: 3000 });
    }).toPass();

    const main = page.getByRole('main');

    await expect(main.getByRole('link', { name: 'Automação' })).toBeVisible();
    await expect(main.getByRole('link', { name: 'Configurações' })).toBeVisible();
    await expect(main.getByRole('link', { name: 'Design System' })).toHaveCount(0);
  }

  await expect(page.getByText(copyright).locator('visible=true')).toBeVisible();
});

test('the nav marks the current page, and "Mais" covers the pages inside it', async ({
  page,
  isMobile,
}) => {
  const nav = page.getByRole('navigation', { name: 'Principal' });
  const current = (name: string): Locator => nav.getByRole('link', { name, exact: true });

  if (!isMobile) {
    for (const [path, name] of [
      ['/calendar', 'Calendário'],
      ['/automation', 'Automação'],
    ] as const) {
      await page.goto(`/api/e2e/login?next=${path}`);
      await expect(current(name), path).toHaveAttribute('aria-current', 'page');
    }
  } else {
    await page.goto('/api/e2e/login?next=/calendar');
    await expect(current('Calendário')).toHaveAttribute('aria-current', 'page');
    await expect(current('Mais')).not.toHaveAttribute('aria-current', 'page');

    for (const path of ['/automation', '/settings']) {
      await page.goto(path);
      await expect(current('Mais'), path).toHaveAttribute('aria-current', 'page');
    }
  }
});

test('the retired /reminders and /queue pages are gone', async ({ page }) => {
  await page.goto('/api/e2e/login');

  for (const path of ['/reminders', '/queue']) {
    const response = await page.goto(path);

    expect(response?.status(), path).toBe(404);
  }
});

test('/design-system opens behind the login and shows the brand', async ({ page }) => {
  await page.goto('/api/e2e/login?next=/design-system');
  await expect(page.getByRole('heading', { name: 'Marca' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Botões' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sobreposições' })).toBeVisible();
});

test('Configurações > Aparência leads to the Design System', async ({ page, isMobile }) => {
  await page.goto('/api/e2e/login?next=/settings');

  const link = page
    .locator('div:has(> #aparencia)')
    .getByRole('link', { name: 'Abrir o Design System' });

  await expect(link).toBeVisible();
  expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

  await expect(async () => {
    if (isMobile) {
      await link.click(); // before hydration the click may be lost
    } else {
      await link.focus();
      await page.keyboard.press('Enter');
    }

    await expect(page).toHaveURL(/\/design-system$/, { timeout: 3000 });
  }).toPass();
  await expect(page.getByRole('heading', { name: 'Design System', level: 1 })).toBeVisible();
});

test('login and public pages without console errors, without a CSP violation and without local Web Analytics', async ({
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
    // leaves time for hydration and late scripts to run before checking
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

test('full navigation from an internal page to a public one carries neither the path nor the query in the referrer', async ({
  page,
}) => {
  // The Web Analytics script reads `document.referrer` on its own (outside `beforeSend`),
  // so the referrer policy is what keeps /leads/<id>?q=… from reaching a third party.
  await page.goto('/api/e2e/login');
  await page.goto('/leads?q=Padaria%20X');
  await expect(page).toHaveURL(/\/leads\?q=/);

  const origin = new URL(page.url()).origin;

  await page.evaluate(() => {
    // click on a plain <a>: full load, like the redirect of an expired session
    const link = document.createElement('a');

    link.href = '/privacy';
    document.body.append(link);
    link.click();
  });
  await expect(page).toHaveURL(/\/privacy$/);
  expect(await page.evaluate(() => document.referrer)).toBe(`${origin}/`);
});
