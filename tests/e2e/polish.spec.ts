import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { removeLeads, seedDeals } from './db';

test('⌘K palette: opens with Ctrl+K, finds a lead by name, runs an action and closes with Esc', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a paleta é do desktop');

  const [lead] = await seedDeals([`Paleta Teste ${Date.now()}`], null);

  try {
    await page.goto('/api/e2e/login?next=/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const palette = page.getByRole('dialog', { name: 'Paleta de comandos' });

    await expect(async () => {
      await page.keyboard.press('Control+k');
      await expect(palette).toBeVisible({ timeout: 1500 });
    }).toPass(); // the shortcut only exists after hydration
    await expect(palette.getByRole('option', { name: 'Funil' })).toBeVisible();

    const axe = await new AxeBuilder({ page }).include('[cmdk-root]').analyze();

    expect(axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual(
      [],
    );

    await palette.getByRole('combobox').fill(lead!.name.slice(0, 14));
    await palette.getByRole('option', { name: new RegExp(lead!.name) }).click();
    await expect(page).toHaveURL(new RegExp(`lead=${lead!.id}`));

    // the lead drawer is a modal <dialog>: the palette does not open over it
    await expect(page.getByRole('dialog', { name: lead!.name })).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(palette).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/leads$/);
    await page.keyboard.press('Control+k');
    await expect(palette).toBeVisible();
    // the old names still find the renamed entries (search keywords)
    await palette.getByRole('combobox').fill('fila');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/automation$/);

    await page.keyboard.press('Control+k');
    await expect(palette).toBeVisible();
    await palette.getByRole('combobox').fill('lembretes de hoje');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/calendar$/);

    await page.keyboard.press('Control+k');
    await expect(palette).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();
  } finally {
    await removeLeads([lead!.id]);
  }
});

test('settings: score with preview, appearance (density), data and about', async ({ page }) => {
  await page.goto('/api/e2e/login?next=/settings');

  const preview = page.getByTestId('score-preview');

  await expect(preview).toContainText('leads mudam de faixa');
  await page.getByLabel('Verde a partir de').fill('5');
  await expect(preview).toContainText(/\d+ de \d+ leads mudam de faixa/);
  await page.getByLabel('Verde a partir de').fill('70'); // saves nothing: the database stays as it was

  await page.getByRole('button', { name: 'Recalcular' }).click();
  await expect(page.getByText(/lead\(s\) recalculado\(s\)/)).toBeVisible();

  await page.getByRole('radio', { name: 'Compacto' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await page.getByRole('radio', { name: 'Confortável' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'comfortable');

  await expect(page.getByRole('link', { name: 'Exportar CSV' })).toHaveAttribute(
    'href',
    '/api/leads/export',
  );
  await expect(page.getByRole('link', { name: 'Importar CSV' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'LGPD e opt-out' })).toBeVisible();
  await expect(
    page.getByRole('main').getByText(/Lacus Solutions\. Todos os direitos reservados/),
  ).toBeVisible();
});

test('default density: comfortable on mobile, compact on desktop', async ({ page, isMobile }) => {
  await page.goto('/api/e2e/login?next=/settings');
  await expect(page.locator('html')).toHaveAttribute(
    'data-density',
    isMobile ? 'comfortable' : 'compact',
  );
});

test('theme: switched in Configurações and kept after reloading', async ({ page }) => {
  await page.goto('/api/e2e/login?next=/settings');

  const html = page.locator('html');

  await expect(async () => {
    await page.getByRole('radio', { name: 'Claro' }).click();
    await expect(html).toHaveAttribute('data-theme', 'light', { timeout: 1500 });
  }).toPass(); // the click only counts after hydration
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('radio', { name: 'Claro' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: 'Escuro' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
});

test('theme: Sistema follows the operating system outside Configurações', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('theme', 'system'));
  await page.goto('/api/e2e/login?next=/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const html = page.locator('html');

  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveAttribute('data-theme', 'dark');
});

test('theme: an explicit choice ignores the operating system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
  await page.goto('/api/e2e/login?next=/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('sidebar: no theme selector', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a barra lateral é do desktop');

  await page.goto('/api/e2e/login?next=/');

  const sidebar = page.locator('aside');
  const selector = sidebar.getByRole('radiogroup', { name: 'Tema' });

  await expect(sidebar.getByRole('button', { name: 'Sair' })).toBeVisible();
  await expect(selector).toHaveCount(0);
  await sidebar.getByRole('button', { name: 'Recolher menu' }).click();
  await expect(sidebar.getByRole('button', { name: 'Expandir menu' })).toBeVisible();
  await expect(selector).toHaveCount(0);
});

test('sidebar: Configurações in the footer, above Sair', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a barra lateral é do desktop');

  await page.goto('/api/e2e/login?next=/settings');

  const sidebar = page.locator('aside');
  const link = sidebar
    .getByRole('navigation', { name: 'Secundária' })
    .getByRole('link', { name: 'Configurações' });
  const logout = sidebar.getByRole('button', { name: 'Sair' });
  const lastMain = sidebar.getByRole('navigation', { name: 'Principal' }).getByRole('link').last();

  await expect(link).toHaveAttribute('aria-current', 'page');

  const [linkBox, logoutBox, mainBox] = await Promise.all([
    link.boundingBox(),
    logout.boundingBox(),
    lastMain.boundingBox(),
  ]);

  expect(linkBox && logoutBox && mainBox).toBeTruthy();
  expect(linkBox!.y).toBeLessThan(logoutBox!.y);
  expect(linkBox!.y).toBeGreaterThan(mainBox!.y);

  await link.focus();
  await page.keyboard.press('Tab');
  await expect(logout).toBeFocused();

  await sidebar.getByRole('button', { name: 'Recolher menu' }).click();

  const collapsedLink = sidebar.getByRole('link', { name: 'Configurações' });

  await expect(collapsedLink).toHaveAttribute('title', 'Configurações');
  await expect(collapsedLink).toHaveAttribute('aria-current', 'page');
  await sidebar.getByRole('button', { name: 'Expandir menu' }).click();
});

test('scrollbars: thin and themed in both themes on /design-system', async ({
  page,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'WebKit takes the ::-webkit-scrollbar fallback path');

  await page.goto('/api/e2e/login?next=/design-system');

  const boxes = page.getByRole('group', { name: 'Área rolável de exemplo' });

  await expect(boxes).toHaveCount(2);

  // the 48rem content stays inside the scroll box instead of widening the page
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);

  const read = (
    box: ReturnType<typeof boxes.nth>,
  ): Promise<{ color: string; theme: string | undefined; width: string }> =>
    box.evaluate((el) => {
      const cs = getComputedStyle(el);

      return {
        theme: el.closest<HTMLElement>('[data-theme]')?.dataset.theme,
        width: cs.scrollbarWidth,
        color: cs.scrollbarColor,
      };
    });

  const byTheme = new Map(
    (await Promise.all([read(boxes.nth(0)), read(boxes.nth(1))])).map((r) => [r.theme, r]),
  );
  const dark = byTheme.get('dark');
  const light = byTheme.get('light');

  // thumb = `--text-subtle` of each theme, track = transparent
  expect(dark).toMatchObject({ width: 'thin', color: 'rgb(127, 136, 150) rgba(0, 0, 0, 0)' });
  expect(light).toMatchObject({ width: 'thin', color: 'rgb(98, 108, 123) rgba(0, 0, 0, 0)' });

  await page.goto('/funnel');

  const column = page.getByRole('list', { name: /^Cartões de/ }).first();

  await expect(column).toBeVisible();
  expect(await column.evaluate((el) => getComputedStyle(el).scrollbarWidth)).toBe('thin');
});

test('sidebar: collapse toggle sits in the header next to the logo', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the sidebar is desktop only');

  await page.goto('/api/e2e/login?next=/');

  const sidebar = page.locator('aside');
  const logo = sidebar.getByRole('link', { name: 'Lacus CRM, início' });
  const toggle = sidebar.getByRole('button', { name: 'Recolher menu' });

  await expect(toggle).toHaveAttribute('title', 'Recolher menu');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');

  await logo.focus();
  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(sidebar.getByRole('button', { name: /^Buscar/ })).toBeFocused();

  const [logoBox, toggleBox, asideBox] = await Promise.all([
    logo.boundingBox(),
    toggle.boundingBox(),
    sidebar.boundingBox(),
  ]);

  expect(logoBox && toggleBox && asideBox).toBeTruthy();

  const logoCenter = logoBox!.y + logoBox!.height / 2;
  const toggleCenter = toggleBox!.y + toggleBox!.height / 2;

  expect(Math.abs(logoCenter - toggleCenter)).toBeLessThan(8);
  expect(toggleBox!.x).toBeGreaterThan(logoBox!.x + logoBox!.width);
  expect(toggleBox!.x + toggleBox!.width).toBeLessThanOrEqual(asideBox!.x + asideBox!.width);
  expect(toggleBox!.width).toBeGreaterThanOrEqual(44);
  expect(toggleBox!.height).toBeGreaterThanOrEqual(44);

  await toggle.click();

  const expand = sidebar.getByRole('button', { name: 'Expandir menu' });

  await expect(expand).toHaveAttribute('aria-expanded', 'false');
  await expect(expand).toHaveAttribute('title', 'Expandir menu');
  await expect.poll(async () => (await sidebar.boundingBox())?.width).toBeLessThanOrEqual(65);

  const [collapsedLogo, collapsedToggle, collapsedAside] = await Promise.all([
    logo.boundingBox(),
    expand.boundingBox(),
    sidebar.boundingBox(),
  ]);

  expect(collapsedToggle!.y).toBeGreaterThanOrEqual(collapsedLogo!.y + collapsedLogo!.height);
  expect(collapsedToggle!.x).toBeGreaterThanOrEqual(collapsedAside!.x);
  expect(collapsedToggle!.x + collapsedToggle!.width).toBeLessThanOrEqual(
    collapsedAside!.x + collapsedAside!.width,
  );

  await page.reload();
  await expect(sidebar.getByRole('button', { name: 'Expandir menu' })).toBeVisible();
  await sidebar.getByRole('button', { name: 'Expandir menu' }).click();
  await expect(sidebar.getByRole('button', { name: 'Recolher menu' })).toBeVisible();
});
