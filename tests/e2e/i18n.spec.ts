import { expect, type Page, test } from '@playwright/test';

import { removeLeads, seedDeals } from './db';
import { setLocale, watchErrors } from './locale';

const html = (page: Page): ReturnType<Page['locator']> => page.locator('html');
const h1 = (page: Page, name: string): ReturnType<Page['getByRole']> =>
  page.getByRole('heading', { name, level: 1, exact: true });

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
    }

    await expect(page.getByRole('button', { name: 'Log interaction', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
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
