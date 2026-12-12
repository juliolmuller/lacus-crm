import { expect, type Page, test } from '@playwright/test';

import { query, removeLeads, seedDeals } from './db';

const created: string[] = [];

test.afterEach(async () => {
  await removeLeads(created.splice(0));
});

async function seed(): Promise<{ dealId: string; id: string }> {
  const [row] = await seedDeals([`E2E Forms ${Date.now()}`], 'to_diagnose');

  created.push(row!.id);

  return { dealId: row!.dealId!, id: row!.id };
}

const open = (page: Page, dealId: string): Promise<unknown> =>
  page.goto(`/api/e2e/login?next=/funnel/${dealId}`);
const interactionTrigger = (page: Page): ReturnType<Page['getByRole']> =>
  page.getByRole('button', { name: 'Registrar interação', exact: true });
const reminderTrigger = (page: Page): ReturnType<Page['getByRole']> =>
  page.getByRole('button', { name: 'Novo lembrete', exact: true });

test('the forms are collapsed by default', async ({ page }) => {
  const { dealId } = await seed();

  await open(page, dealId);
  await expect(interactionTrigger(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(reminderTrigger(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByLabel('Resumo', { exact: true })).toBeHidden();
  await expect(page.getByLabel('Novo lembrete')).toBeHidden();
});

test('saving an interaction records it, collapses the form and focuses the trigger', async ({
  page,
}, testInfo) => {
  const { dealId, id } = await seed();

  await open(page, dealId);
  await interactionTrigger(page).click();
  await page.getByLabel('Tipo', { exact: true }).selectOption('note');
  await page.getByLabel('Resumo', { exact: true }).fill('Nota do formulário sob demanda');
  await page.getByRole('button', { name: 'Salvar interação' }).click();
  await expect(page.getByText(/^Interação registrada/).last()).toBeVisible();
  await expect(interactionTrigger(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(interactionTrigger(page)).toBeFocused();

  if (testInfo.project.name === 'mobile') {
    await page.getByRole('tab', { name: 'Linha do tempo' }).click();
  }

  await expect(page.getByText('Nota do formulário sob demanda')).toBeVisible();

  const [row] = await query<{ n: string }>(
    'select count(*)::text as n from interactions where lead_id = $1',
    [id],
  );

  expect(row!.n).toBe('1');
});

test('creating a reminder adds it to the list, collapses the form and focuses the trigger', async ({
  page,
}) => {
  const { dealId } = await seed();

  await open(page, dealId);
  await reminderTrigger(page).click();
  await page.getByLabel('Novo lembrete').fill('Lembrete sob demanda');
  await page.getByRole('button', { name: 'Amanhã, 9h30' }).click();
  await expect(page.getByText('Lembrete criado').last()).toBeVisible();
  await expect(page.getByTestId('reminder').getByText('Lembrete sob demanda')).toBeVisible();
  await expect(reminderTrigger(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(reminderTrigger(page)).toBeFocused();
});

test('Escape and "Fechar" collapse the forms and keep the draft', async ({ page }) => {
  const { dealId } = await seed();

  await open(page, dealId);

  await interactionTrigger(page).click();
  await page.getByLabel('Resumo', { exact: true }).fill('Rascunho');
  await page.keyboard.press('Escape');
  await expect(interactionTrigger(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(interactionTrigger(page)).toBeFocused();
  await interactionTrigger(page).click();
  await expect(page.getByLabel('Resumo', { exact: true })).toHaveValue('Rascunho');

  await reminderTrigger(page).click();
  await page.getByLabel('Novo lembrete').fill('Rascunho de lembrete');
  await page.getByRole('button', { name: 'Fechar' }).last().click();
  await expect(reminderTrigger(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(reminderTrigger(page)).toBeFocused();
  await reminderTrigger(page).click();
  await expect(page.getByLabel('Novo lembrete')).toHaveValue('Rascunho de lembrete');
});

test('an interaction draft survives a refresh caused by another action', async ({ page }) => {
  const { dealId } = await seed();

  await open(page, dealId);
  await interactionTrigger(page).click();
  await page.getByLabel('Resumo', { exact: true }).fill('Rascunho que sobrevive');
  await reminderTrigger(page).click();
  await page.getByRole('button', { name: 'Amanhã, 9h30' }).click();
  await expect(page.getByText('Lembrete criado').last()).toBeVisible();
  await expect(reminderTrigger(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByLabel('Resumo', { exact: true })).toHaveValue('Rascunho que sobrevive');
});

test('desktop: the timeline stays in view while both forms are open', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop layout');

  const { dealId } = await seed();

  await open(page, dealId);
  await interactionTrigger(page).click();
  await reminderTrigger(page).click();
  await expect(page.getByRole('region', { name: 'Linha do tempo' })).toBeInViewport();
});

test('a do-not-contact lead cannot open the forms', async ({ page }) => {
  const { dealId, id } = await seed();

  await query('update leads set do_not_contact = true where id = $1', [id]);
  await open(page, dealId);
  await expect(interactionTrigger(page)).toBeDisabled();
  await expect(reminderTrigger(page)).toHaveCount(0);
});
