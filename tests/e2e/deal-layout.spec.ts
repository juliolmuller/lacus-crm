import { expect, test } from '@playwright/test';

import { query, removeLeads, seedDeals } from './db';

const created: string[] = [];

test.afterEach(async () => {
  await removeLeads(created.splice(0));
});

async function seedLongDeal(): Promise<{ dealId: string; id: string; name: string }> {
  const [row] = await seedDeals([`E2E Layout ${Date.now()}`], 'to_diagnose');

  created.push(row!.id);
  await query(
    `insert into interactions (lead_id, deal_id, type, direction, summary, occurred_at, created_by)
     select $1, $2, 'call', 'outbound', 'Ligação layout ' || n, now() - (n || ' hours')::interval, 'mcp'
     from generate_series(1, 30) n`,
    [row!.id, row!.dealId],
  );

  return { dealId: row!.dealId!, id: row!.id, name: row!.name };
}

test('desktop: the timeline sits next to the data and scrolls on its own', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop layout');

  const deal = await seedLongDeal();

  await page.goto(`/api/e2e/login?next=/funnel/${deal.dealId}`);

  const region = page.getByRole('region', { name: 'Linha do tempo' });
  const data = page.locator('section[aria-labelledby="deal-data"]');

  await expect(region).toBeVisible();
  await expect(data).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dados', level: 2 })).toBeInViewport();
  await expect(region).toBeInViewport();
  await expect(page.getByRole('tablist', { name: 'Seções da negociação' })).toHaveCount(0);

  const dataBox = (await data.boundingBox())!;
  const regionBox = (await region.boundingBox())!;
  const leadBox = (await page.locator('section[aria-labelledby="deal-lead"]').boundingBox())!;

  expect(regionBox.x).toBeGreaterThanOrEqual(dataBox.x + dataBox.width);
  // the lead section sits below the deal data and left of the timeline
  expect(leadBox.y).toBeGreaterThanOrEqual(dataBox.y + dataBox.height);
  expect(regionBox.x).toBeGreaterThanOrEqual(leadBox.x + leadBox.width);
  expect(await region.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);

  // fixed: the box spans the content area from the first load
  const box = region.locator('..');
  const back = (await page.getByRole('main').getByRole('link', { name: 'Funil' }).boundingBox())!;
  const viewport = page.viewportSize()!;
  const boxTop = (await box.boundingBox())!;

  expect(Math.abs(boxTop.y - back.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(boxTop.y + boxTop.height - (viewport.height - 32))).toBeLessThanOrEqual(1);

  const link = (await page.getByRole('link', { name: 'Abrir ficha completa' }).boundingBox())!;
  const h1 = (await page.getByRole('heading', { level: 1 }).boundingBox())!;

  expect(link.x + link.width).toBeLessThanOrEqual(boxTop.x);
  expect(h1.x + h1.width).toBeLessThanOrEqual(boxTop.x);

  // scrolling the page does not move the box
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(region).toBeInViewport();

  const boxAfter = (await box.boundingBox())!;

  expect(Math.abs(boxAfter.y - boxTop.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(boxAfter.height - boxTop.height)).toBeLessThanOrEqual(1);

  await region.focus();
  await expect(region).toBeFocused();

  const before = await region.evaluate((el) => el.scrollTop);

  await page.keyboard.press('PageDown');
  await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBeGreaterThan(before);
});

test('tablet: the timeline fills the space between the shell header and the bottom nav', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop project resized to a tablet');

  const deal = await seedLongDeal();

  await page.setViewportSize({ width: 820, height: 900 });
  await page.goto(`/api/e2e/login?next=/funnel/${deal.dealId}`);

  const region = page.getByRole('region', { name: 'Linha do tempo' });
  const nav = page.getByRole('navigation', { name: 'Principal' });

  await expect(region).toBeVisible();
  await expect(nav).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Seções da negociação' })).toHaveCount(0);

  const box = region.locator('..');
  const back = (await page.getByRole('main').getByRole('link', { name: 'Funil' }).boundingBox())!;
  const before = (await box.boundingBox())!;
  const navBox = (await nav.boundingBox())!;

  expect(Math.abs(before.y - back.y)).toBeLessThanOrEqual(1);
  expect(before.y + before.height).toBeLessThanOrEqual(navBox.y);

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

  const after = (await box.boundingBox())!;

  expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1);
});

test('mobile: the timeline lives in its own tab', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'mobile layout');

  const deal = await seedLongDeal();

  await page.goto(`/api/e2e/login?next=/funnel/${deal.dealId}`);

  const tablist = page.getByRole('tablist', { name: 'Seções da negociação' });
  const deals = page.getByRole('tab', { name: 'Negociação', exact: true });
  const lead = page.getByRole('tab', { name: 'Lead', exact: true });
  const timeline = page.getByRole('tab', { name: 'Linha do tempo' });
  const region = page.getByRole('region', { name: 'Linha do tempo' });
  const header = [
    page.getByRole('link', { name: 'Abrir ficha completa' }),
    page.getByRole('button', { name: 'Adiar negociação' }),
  ];

  await expect(tablist).toBeVisible();
  await expect(deals).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Dados', level: 2 })).toBeVisible();
  await expect(region).toBeHidden();

  for (const h of header) await expect(h).toBeVisible();

  await timeline.click();
  await expect(region).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dados', level: 2 })).toBeHidden();
  await expect(page.getByLabel('Título')).toBeHidden();

  for (const h of header) await expect(h).toBeVisible();

  // the timeline exists once
  await expect(page.getByRole('region', { name: 'Linha do tempo' })).toHaveCount(1);
  await expect(page.getByText('Ligação layout 1', { exact: true })).toHaveCount(1);

  // keyboard: arrows wrap, Home/End jump
  await deals.click();
  await expect(deals).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(lead).toBeFocused();
  await expect(lead).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(timeline).toBeFocused();
  await expect(timeline).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(deals).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('End');
  await expect(timeline).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Home');
  await expect(deals).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(timeline).toHaveAttribute('aria-selected', 'true');
});
