import { expect, type Locator, type Page, test } from '@playwright/test';

import { query, removeLeads, seedDeals } from './db';

const created: string[] = [];

test.afterEach(async () => {
  await removeLeads(created.splice(0));
});

/**
 * A lead with an open deal plus an older, lost one.
 */
async function seed(): Promise<{ id: string; lostId: string; name: string; openId: string }> {
  const [row] = await seedDeals([`E2E Deal Lead ${Date.now()}`], 'to_diagnose');

  created.push(row!.id);

  const [lost] = await query<{ id: string }>(
    `insert into deals (lead_id, stage_id, title, position, status, lost_reason, lost_at, created_at)
     select $1, stage_id, 'Negociação antiga', 'a0', 'lost', 'Sem orçamento', now(), now() - interval '10 days'
     from deals where id = $2
     returning id`,
    [row!.id, row!.dealId],
  );

  return { id: row!.id, name: row!.name, openId: row!.dealId!, lostId: lost!.id };
}

const leadTab = (page: Page): Locator => page.getByRole('tab', { name: 'Lead', exact: true });

async function openLeadSection(page: Page, dealId: string): Promise<Locator> {
  await page.goto(`/api/e2e/login?next=/funnel/${dealId}`);

  if (page.viewportSize()!.width < 768) await leadTab(page).click();

  const section = page.locator('section[aria-labelledby="deal-lead"]');

  await expect(section).toBeVisible();
  await expect(section.getByRole('tablist', { name: 'Seções do lead' })).toBeVisible();

  return section;
}

test('reads and edits the lead in place from the deal page', async ({ page }) => {
  const lead = await seed();
  const section = await openLeadSection(page, lead.openId);
  const phone = `(41) 9${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

  await expect(section.getByRole('tab', { name: 'Resumo' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(section.getByText('Telefone', { exact: true })).toBeVisible();

  await section.getByRole('tab', { name: 'Dados' }).click();
  await section.getByLabel('Telefone').fill(phone);
  await section.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Lead salvo')).toBeVisible();

  await section.getByRole('tab', { name: 'Resumo' }).click();
  await expect(section.locator('dd').filter({ hasText: phone })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/funnel/${lead.openId}$`));

  await page.reload();

  if (page.viewportSize()!.width < 768) await leadTab(page).click();

  await expect(section.locator('dd').filter({ hasText: phone })).toBeVisible();
});

test('the deals tab marks the current deal and links to the others', async ({ page }) => {
  const lead = await seed();
  const section = await openLeadSection(page, lead.openId);

  await section.getByRole('tab', { name: 'Negociações' }).click();

  const current = section.locator('li[aria-current="true"]');

  await expect(current).toHaveCount(1);
  await expect(current).toContainText('esta negociação');
  await expect(current.getByRole('link')).toHaveCount(0);

  await section.getByRole('link', { name: 'Negociação antiga' }).click();
  await expect(page).toHaveURL(new RegExp(`/funnel/${lead.lostId}$`));
});

test('the full record link opens the lead, whose deals list the open one first', async ({
  page,
}) => {
  const lead = await seed();

  await page.goto(`/api/e2e/login?next=/funnel/${lead.openId}`);
  await page.getByRole('link', { name: 'Abrir ficha completa' }).click();
  await expect(page).toHaveURL(new RegExp(`/leads/${lead.id}$`));

  await page.getByRole('tab', { name: 'Negociação' }).click();

  const links = page.getByRole('tabpanel', { name: 'Negociação' }).getByRole('link');

  await expect(links.first()).toHaveText(lead.name);
  await links.first().click();
  await expect(page).toHaveURL(new RegExp(`/funnel/${lead.openId}$`));
});
