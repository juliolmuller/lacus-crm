import { expect, type Page, test } from '@playwright/test';

import { query, removeLeads, seedDeals } from './db';
import { setLocale, watchErrors } from './locale';

const html = (page: Page): ReturnType<Page['locator']> => page.locator('html');
const h1 = (page: Page, name: string): ReturnType<Page['getByRole']> =>
  page.getByRole('heading', { name, level: 1, exact: true });

// interface words that never appear in stored data
const PT_UI_WORDS =
  /(?<!\p{L})(?:Salvar|Cancelar|Fechar|Editar|Excluir|Adicionar|Buscar|Nenhuma?|Carregando|Voltar|Configurações|Negociações|Lembretes|Etapas?|Situação|Prioridade|Hoje|Ontem|Amanhã)(?!\p{L})/u;

test('the language changes in Settings, stays after a reload and changes back, without a URL change', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('theme', 'light');
    localStorage.setItem('density', 'compact');
  });
  await page.goto('/api/e2e/login?next=/settings');
  await expect(h1(page, 'Configurações')).toBeVisible();
  await expect(html(page)).toHaveAttribute('lang', 'pt-BR');

  const url = page.url();
  const english = page.getByRole('radio', { name: 'English' });
  const portuguese = page.getByRole('radio', { name: 'Português (Brasil)' });

  await expect(page.getByRole('radiogroup', { name: 'Idioma' })).toBeVisible();
  await expect(portuguese).toBeChecked();
  expect((await english.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await expect(async () => {
    await english.click(); // before hydration the click may be lost
    await expect(html(page)).toHaveAttribute('lang', 'en', { timeout: 3000 });
  }).toPass();
  // server-rendered (h1) and client-rendered (radiogroup, navigation) text change together
  await expect(h1(page, 'Settings')).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Language' })).toBeVisible();
  await expect(english).toBeChecked();
  await expect(page).toHaveTitle('Settings · Lacus CRM');
  expect(page.url()).toBe(url);
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  await expect(html(page)).toHaveAttribute('data-density', 'compact');

  await page.reload();
  await expect(h1(page, 'Settings')).toBeVisible();
  await expect(html(page)).toHaveAttribute('lang', 'en');

  await expect(async () => {
    await portuguese.click();
    await expect(html(page)).toHaveAttribute('lang', 'pt-BR', { timeout: 3000 });
  }).toPass();
  await expect(h1(page, 'Configurações')).toBeVisible();
  await page.reload();
  await expect(h1(page, 'Configurações')).toBeVisible();
});

test('the language stays as it was, with a warning, when it cannot be saved', async ({ page }) => {
  await page.goto('/api/e2e/login?next=/settings');
  await page.route('**/settings', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.fallback(),
  );

  const english = page.getByRole('radio', { name: 'English' });

  await expect(async () => {
    await english.click(); // before hydration the click may be lost
    await expect(page.getByText('Não foi possível trocar o idioma')).toBeVisible({ timeout: 3000 });
  }).toPass();
  await expect(page.getByRole('radio', { name: 'Português (Brasil)' })).toBeChecked();
  await expect(html(page)).toHaveAttribute('lang', 'pt-BR');
  await expect(h1(page, 'Configurações')).toBeVisible();
});

test('a failed save keeps the language another tab saved meanwhile', async ({
  page,
  context,
  baseURL,
}) => {
  await page.goto('/api/e2e/login?next=/settings');
  await page.route('**/settings', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();

    await setLocale(context, baseURL, 'en'); // the other tab, while this request is on its way

    return route.abort();
  });

  const failed = page.waitForEvent('requestfailed', (r) => r.method() === 'POST');
  const english = page.getByRole('radio', { name: 'English' });

  await expect(async () => {
    await english.click(); // before hydration the click may be lost
    await expect(english).toBeChecked({ timeout: 3000 });
  }).toPass();
  await failed;
  await expect(h1(page, 'Settings')).toBeVisible();
  await expect(html(page)).toHaveAttribute('lang', 'en');
  await expect(english).toBeChecked();
  // the language is the one that was asked for: nothing to warn about
  await expect(page.getByText(/Não foi possível trocar o idioma|Could not change/)).toHaveCount(0);
});

test('a save that fails for lack of connection brings the server text when it reconnects', async ({
  page,
  context,
  baseURL,
}) => {
  await page.goto('/api/e2e/login?next=/settings');
  await page.route('**/settings', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();

    await setLocale(context, baseURL, 'en'); // the other tab, right before the connection drops
    await context.setOffline(true);

    return route.abort();
  });

  const failed = page.waitForEvent('requestfailed', (r) => r.method() === 'POST');
  const english = page.getByRole('radio', { name: 'English' });

  await expect(async () => {
    await english.click(); // before hydration the click may be lost
    await expect(english).toBeChecked({ timeout: 3000 });
  }).toPass();
  await failed;
  await expect(h1(page, 'Configurações')).toBeVisible();
  await context.setOffline(false);
  await expect(h1(page, 'Settings')).toBeVisible();
});

test('the arrow keys choose the language, with a single Tab stop', async ({ page }) => {
  await page.goto('/api/e2e/login?next=/settings');

  const english = page.getByRole('radio', { name: 'English' });
  const portuguese = page.getByRole('radio', { name: 'Português (Brasil)' });

  await expect(portuguese).toHaveAttribute('tabindex', '0');
  await expect(english).toHaveAttribute('tabindex', '-1');
  await expect(async () => {
    await portuguese.press('ArrowRight'); // before hydration the key may be lost
    await expect(english).toBeChecked({ timeout: 3000 });
  }).toPass();
  await expect(english).toBeFocused();
  await expect(english).toHaveAttribute('tabindex', '0');
  await english.press('Control+ArrowRight'); // a shortcut of the browser, not a choice
  await expect(english).toBeChecked();
  await expect(h1(page, 'Settings')).toBeVisible();
});

test('another tab follows the language on coming back to it', async ({
  page,
  context,
  baseURL,
}) => {
  await page.goto('/api/e2e/login?next=/settings');
  await expect(h1(page, 'Configurações')).toBeVisible();
  await setLocale(context, baseURL, 'en');
  await expect(async () => {
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(html(page)).toHaveAttribute('lang', 'en', { timeout: 3000 });
  }).toPass();
  await expect(h1(page, 'Settings')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'English' })).toBeChecked();
});

test('a tab that follows the language offline brings the server text when it reconnects', async ({
  page,
  context,
  baseURL,
}) => {
  await page.goto('/api/e2e/login?next=/settings');
  await expect(async () => {
    // the group only answers after hydration
    await page.getByRole('radio', { name: 'Português (Brasil)' }).press('End');
    await expect(page.getByRole('radio', { name: 'English' })).toBeChecked({ timeout: 3000 });
  }).toPass();
  await expect(h1(page, 'Settings')).toBeVisible();
  await context.setOffline(true);
  await setLocale(context, baseURL, 'pt-BR');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('radiogroup', { name: 'Idioma' })).toBeVisible();
  await expect(h1(page, 'Settings')).toBeVisible();
  await context.setOffline(false);
  await expect(h1(page, 'Configurações')).toBeVisible();
});

test('every screen opens in English', async ({ page, context, baseURL }) => {
  const errors = watchErrors(page);
  const [lead] = await seedDeals([`E2E English ${Date.now()}`], 'to_diagnose');

  try {
    await setLocale(context, baseURL, 'en');
    await page.goto('/api/e2e/login?next=/');

    for (const [path, heading] of [
      ['/', 'Overview'],
      ['/leads', 'Leads'],
      ['/leads/import', 'Import CSV'],
      ['/funnel', 'Pipeline'],
      ['/calendar', 'Calendar'],
      ['/automation', 'Automation'],
      ['/settings', 'Settings'],
      ['/more', 'More'],
      [`/leads/${lead!.id}`, lead!.name],
      [`/funnel/${lead!.dealId}`, lead!.name],
    ] as const) {
      await page.goto(path);
      await expect(h1(page, heading), path).toBeVisible();
      await expect(html(page), path).toHaveAttribute('lang', 'en');
      expect(await page.locator('main').innerText(), path).not.toMatch(PT_UI_WORDS);
    }

    await expect(page.getByRole('button', { name: 'Log interaction', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await removeLeads([lead!.id]);
  }
});

test('the review count of the leads table follows the language', async ({
  page,
  context,
  baseURL,
}) => {
  const name = `E2E Reviews ${Date.now()}`;
  const [lead] = await seedDeals([name], null);

  try {
    await query('update leads set maps_rating = 4.8, maps_reviews = 1234 where id = $1', [
      lead!.id,
    ]);
    await page.goto(`/api/e2e/login?next=${encodeURIComponent(`/leads?q=${name}`)}`);
    await expect(page.getByText('4,8 (1.234)')).toBeVisible();
    await setLocale(context, baseURL, 'en');
    await page.reload();
    await expect(page.getByText('4.8 (1,234)')).toBeVisible();
  } finally {
    await removeLeads([lead!.id]);
  }
});

test('a validation error of a Server Action comes in English', async ({
  page,
  context,
  baseURL,
}) => {
  await setLocale(context, baseURL, 'en');
  await page.goto('/api/e2e/login?next=/leads');
  await page.getByRole('button', { name: 'New lead' }).click();

  const dialog = page.getByRole('dialog', { name: 'New lead' });

  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Business name').fill('   ');
  await dialog.getByLabel('Niche').selectOption({ index: 1 });
  await dialog.getByLabel('City / neighborhood').fill('Xaxim, Curitiba/PR');
  await dialog.getByRole('button', { name: 'Create lead' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'Name, niche and "City / neighborhood" are required',
  );
});

test('a number typed the English way is refused instead of shrinking', async ({
  page,
  context,
  baseURL,
}) => {
  await setLocale(context, baseURL, 'en');
  await page.goto('/api/e2e/login?next=/leads');
  await page.getByRole('button', { name: 'New lead' }).click();

  const dialog = page.getByRole('dialog', { name: 'New lead' });

  await dialog.getByLabel('Business name').fill('E2E English number');
  await dialog.getByLabel('Niche').selectOption({ index: 1 });
  await dialog.getByLabel('City / neighborhood').fill('Xaxim, Curitiba/PR');
  await dialog.getByLabel('Maps reviews').fill('1,250');
  await dialog.getByRole('button', { name: 'Create lead' }).click();
  await expect(dialog.getByRole('alert')).toContainText('not in the Brazilian number format');
});

test('the login and the public pages follow the cookie without a session', async ({
  page,
  context,
  baseURL,
}) => {
  await setLocale(context, baseURL, 'en');

  for (const [path, heading, title] of [
    ['/login', 'Sign in', 'Sign in · Lacus CRM'],
    ['/about', 'Lacus CRM', 'About · Lacus CRM'],
    ['/privacy', 'Privacy Policy', 'Privacy Policy · Lacus CRM'],
    ['/terms', 'Terms of Use', 'Terms of Use · Lacus CRM'],
  ] as const) {
    await page.goto(path);
    await expect(h1(page, heading), path).toBeVisible();
    await expect(html(page), path).toHaveAttribute('lang', 'en');
    await expect(page, path).toHaveTitle(title);
  }
});
