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
// By role, not by label: the embedded lead's "Resumo" tabpanel is labelled by its tab, so
// `getByLabel('Resumo')` also matches it and trips strict mode
const summaryField = (page: Page): ReturnType<Page['getByRole']> =>
  page.getByRole('textbox', { name: 'Resumo', exact: true });

test('the forms are collapsed by default', async ({ page }) => {
  const { dealId } = await seed();

  await open(page, dealId);
  await expect(interactionTrigger(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(reminderTrigger(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(summaryField(page)).toBeHidden();
  await expect(page.getByLabel('Novo lembrete')).toBeHidden();
});

test('saving an interaction records it, collapses the form and focuses the trigger', async ({
  page,
}, testInfo) => {
  const { dealId, id } = await seed();

  await open(page, dealId);
  await interactionTrigger(page).click();
  await page.getByLabel('Tipo', { exact: true }).selectOption('note');
  await summaryField(page).fill('Nota do formulário sob demanda');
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
  await summaryField(page).fill('Rascunho');
  await page.keyboard.press('Escape');
  await expect(interactionTrigger(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(interactionTrigger(page)).toBeFocused();
  await interactionTrigger(page).click();
  await expect(summaryField(page)).toHaveValue('Rascunho');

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
  await summaryField(page).fill('Rascunho que sobrevive');
  await reminderTrigger(page).click();
  await page.getByRole('button', { name: 'Amanhã, 9h30' }).click();
  await expect(page.getByText('Lembrete criado').last()).toBeVisible();
  await expect(reminderTrigger(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(summaryField(page)).toHaveValue('Rascunho que sobrevive');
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

interface Box {
  height: number;
  width: number;
  x: number;
  y: number;
}

const box = async (locator: ReturnType<Page['getByRole']>): Promise<Box> => {
  const b = await locator.boundingBox();

  expect(b).not.toBeNull();

  return b!;
};

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('the interaction trigger sits in the header next to the postpone button', async ({
  page,
}, testInfo) => {
  const { dealId } = await seed();

  await open(page, dealId);

  const header = page.locator('header').filter({ hasText: 'Abrir ficha completa' });
  const trigger = header.getByRole('button', { name: 'Registrar interação', exact: true });
  const postpone = header.getByRole('button', { name: /Adiar negociação/ });

  await expect(trigger).toBeVisible();
  await expect(postpone).toBeVisible();
  expect(overlaps(await box(trigger), await box(postpone))).toBe(false);

  if (testInfo.project.name === 'desktop') {
    expect(Math.abs((await box(trigger)).y - (await box(postpone)).y)).toBeLessThan(8);
  }
});

test('the trigger works from every mobile tab', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'tabs exist below md');

  const { dealId } = await seed();

  await open(page, dealId);

  for (const tab of ['Lead', 'Linha do tempo']) {
    await page.getByRole('tab', { name: tab }).click();
    await expect(interactionTrigger(page)).toBeVisible();
    await interactionTrigger(page).click();
    await expect(summaryField(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(interactionTrigger(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(interactionTrigger(page)).toBeFocused();
  }
});

test('won and lost deals still show the trigger', async ({ page }) => {
  for (const status of ['won', 'lost']) {
    const { dealId } = await seed();

    await query('update deals set status = $2 where id = $1', [dealId, status]);
    await open(page, dealId);
    await expect(interactionTrigger(page)).toBeEnabled();
    await expect(page.getByRole('button', { name: /Adiar negociação/ })).toHaveCount(0);
  }
});

test('Escape on the postpone button does not collapse the form', async ({ page }) => {
  const { dealId } = await seed();

  await open(page, dealId);
  await interactionTrigger(page).click();
  await page.getByRole('button', { name: /Adiar negociação/ }).focus();
  await page.keyboard.press('Escape');
  await expect(interactionTrigger(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(summaryField(page)).toBeVisible();

  // control: the same key from the trigger does collapse it, so the check above is not vacuous
  await interactionTrigger(page).focus();
  await page.keyboard.press('Escape');
  await expect(interactionTrigger(page)).toHaveAttribute('aria-expanded', 'false');
});

test('a snoozed deal shows the banner and the trigger without overlap', async ({ page }) => {
  const { dealId } = await seed();

  await query(
    'update deals set snoozed_until = current_date + 10, snoozed_at = now() where id = $1',
    [dealId],
  );
  await open(page, dealId);

  const banner = page.getByText(/Adiada até/).first();

  await expect(banner).toBeVisible();
  await expect(interactionTrigger(page)).toBeVisible();
  expect(overlaps(await box(interactionTrigger(page)), await box(banner))).toBe(false);
  await interactionTrigger(page).click();

  const field = summaryField(page);

  await expect(field).toBeVisible();
  expect((await box(field)).y).toBeGreaterThan((await box(interactionTrigger(page))).y);
});
