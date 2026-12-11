import { expect, type Locator, test } from '@playwright/test';

import { query, removeLeads, seedDeals } from './db';

const stamp = (): string => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const created: string[] = [];

test.afterEach(async () => {
  await removeLeads(created.splice(0));
});

test('dashboard: KPIs, blocks and the period, niche and region filters in the URL', async ({
  page,
}) => {
  await page.goto('/api/e2e/login?next=/');
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();

  const kpis = page.getByTestId('kpis');
  for (const label of [
    'Leads novos',
    'Abordados',
    'Taxa de resposta',
    'Taxa de ganho',
    'Valor em aberto',
    'Score médio',
  ])
    await expect(kpis.getByText(label, { exact: true })).toBeVisible();
  for (const name of [
    'Follow-ups',
    'Melhores próximos',
    'Funil',
    'Prospecção',
    'Distribuição dos leads',
    'Atividade recente',
  ])
    await expect(page.getByRole('region', { name, exact: true })).toBeVisible();

  // nothing widens the page (the charts' sr-only tables once overflowed the width on mobile)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const filters = page.getByTestId('dashboard-filters');

  await expect(filters.getByRole('button', { name: '30 dias' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await filters.getByRole('button', { name: '7 dias' }).click();
  await expect(page).toHaveURL(/period=7/);
  await expect(kpis.getByText('nos últimos 7 dias').first()).toBeVisible();
  await filters.getByRole('button', { name: 'Tudo' }).click();
  await expect(page).toHaveURL(/period=all/);
  await expect(kpis.getByText('em todo o período').first()).toBeVisible();

  const niche = filters.getByLabel('Nicho');
  const first = await niche.locator('option:not([value=""])').first().getAttribute('value');

  await niche.selectOption(first!);
  await expect(page).toHaveURL(new RegExp(`niche=${first}`));
  await page.reload(); // the filter comes from the URL
  await expect(filters.getByLabel('Nicho')).toHaveValue(first!);
  await expect(filters.getByRole('button', { name: 'Tudo' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await filters.getByLabel('Nicho').selectOption('');
  await expect(page).not.toHaveURL(/niche=/);
});

test('dashboard: postponed deals only count with the toggle, which persists in the URL', async ({
  page,
}) => {
  const [lead] = await seedDeals([`E2E Adiada ${stamp()}`], 'talking');

  created.push(lead!.id);
  await query(
    "update deals set value = 1234, snoozed_until = (now() at time zone 'America/Sao_Paulo')::date + 7, snoozed_at = now() where id = $1",
    [lead!.dealId],
  );
  await page.goto('/api/e2e/login?next=/?period=all');

  const card = page.getByTestId('kpis').getByText('Valor em aberto', { exact: true }).locator('..');
  const count = async (): Promise<number> =>
    Number(/(\d+) negociações/.exec((await card.textContent()) ?? '')?.[1] ?? NaN);
  const toggle = page.getByTestId('dashboard-filters').getByLabel('Incluir negociações adiadas');

  await expect(toggle).not.toBeChecked();
  await expect(card).toContainText('negociações');

  // other specs seed and delete open deals in the same database in parallel, so
  // compare relative movement instead of exact counts (the int tests cover those)
  const before = await count();

  await toggle.check();
  await expect(page).toHaveURL(/includeSnoozed=true/);
  await expect.poll(count).toBeGreaterThan(before);

  const included = await count();

  await page.reload();
  await expect(toggle).toBeChecked();
  await expect.poll(count).toBeGreaterThan(before);
  await toggle.uncheck();
  await expect(page).not.toHaveURL(/includeSnoozed/);
  await expect.poll(count).toBeLessThan(included);
});

test('an overdue follow-up shows on the dashboard and Concluir removes it', async ({ page }) => {
  const tag = stamp();
  const [lead] = await seedDeals([`E2E Painel ${tag}`], null);

  created.push(lead!.id);
  await query(
    "insert into reminders (lead_id, title, due_at) values ($1, $2, now() - interval '3 hours')",
    [lead!.id, `Ligar ${tag}`],
  );
  await page.goto('/api/e2e/login?next=/?period=all');

  const band = page.getByTestId('followups-overdue');
  const item = band.getByTestId('reminder').filter({ hasText: `Ligar ${tag}` });

  await expect(item).toContainText('Atrasado');
  await item.getByRole('button', { name: 'Concluir' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Concluir', exact: true }).click();
  await expect(item).toHaveCount(0);

  const [r] = await query<{ status: string }>('select status from reminders where title = $1', [
    `Ligar ${tag}`,
  ]);

  expect(r!.status).toBe('done');
});

test('home: a postponed deal resuming soon shows as a resume item that opens and reactivates', async ({
  page,
}) => {
  const name = `E2E Retomada ${stamp()}`;
  const [lead] = await seedDeals([name], 'to_diagnose');

  created.push(lead!.id);
  await query(
    "update deals set snoozed_until = (now() at time zone 'America/Sao_Paulo')::date + 2, snoozed_at = now() where lead_id = $1",
    [lead!.id],
  );
  await page.goto('/api/e2e/login?next=/?period=all');

  const item = page
    .getByTestId('followups-next7')
    .getByTestId('resume-deal')
    .filter({ hasText: name });

  await expect(item).toContainText('Retomar negociação');
  await item.getByRole('link', { name: 'Abrir negociação' }).click();
  await expect(page).toHaveURL(new RegExp(`/funnel/${lead!.dealId}$`));
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();

  await page.goBack();
  await expect(item).toBeVisible();
  await item.getByRole('button', { name: 'Reativar agora' }).click();
  await expect(page.getByText('Negociação reativada.')).toBeVisible();
  await expect(item).toHaveCount(0);

  const [d] = await query<{ snoozed_until: null | string }>(
    'select snoozed_until from deals where lead_id = $1',
    [lead!.id],
  );

  expect(d!.snoozed_until).toBeNull();
});

test('the follow-up shows the Claude session shortcut only with an http(s) link', async ({
  page,
}) => {
  const tag = stamp();
  const [a, b, c] = await seedDeals(
    [`E2E Sessão A ${tag}`, `E2E Sessão B ${tag}`, `E2E Sessão C ${tag}`],
    'created',
  );

  created.push(a!.id, b!.id, c!.id);
  await query('update leads set session_url = $1 where id = $2', [
    'https://claude.ai/chat/e2e',
    a!.id,
  ]);
  await query('update leads set session_url = $1 where id = $2', ['javascript:alert(1)', b!.id]);

  for (const l of [a!, b!, c!])
    await query(
      "insert into reminders (lead_id, title, due_at) values ($1, $2, now() - interval '3 hours')",
      [l.id, `Ligar ${l.name}`],
    );

  // the link opens another tab: only the context route reaches the popup
  await page
    .context()
    .route('https://claude.ai/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '' }),
    );
  await page.goto('/api/e2e/login?next=/?period=all');

  const band = page.getByTestId('followups-overdue');
  const item = (name: string): Locator =>
    band.getByTestId('reminder').filter({ hasText: `Ligar ${name}` });
  const link = (name: string): Locator =>
    item(name).getByRole('link', { name: `Sessão do Claude de ${name}` });
  const la = link(a!.name);

  await expect(la).toBeVisible();
  await expect(la).toHaveAttribute('href', 'https://claude.ai/chat/e2e');
  await expect(la).toHaveAttribute('target', '_blank');
  await expect(la).toHaveAttribute('rel', 'noopener noreferrer');

  const box = (await la.boundingBox())!;

  expect(box.width).toBeGreaterThanOrEqual(24);
  expect(box.height).toBeGreaterThanOrEqual(24);

  // the 44 px touch area comes from the pseudo-element, which boundingBox does not include
  const touchHeight = await la.evaluate((el) =>
    parseFloat(getComputedStyle(el, '::before').height),
  );

  expect(touchHeight).toBeGreaterThanOrEqual(44);
  await expect(item(b!.name)).toBeVisible();
  await expect(link(b!.name)).toHaveCount(0);
  await expect(item(c!.name)).toBeVisible();
  await expect(link(c!.name)).toHaveCount(0);

  await la.focus();
  await expect(la).toBeFocused();

  const popup = page.context().waitForEvent('page');

  await la.click();
  await (await popup).close();
});

test.describe('somente desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'estado global (api_usage_log do dia)');

  test('API usage above the budget shows an alert and a red bar', async ({ page }) => {
    const [row] = await query<{ id: number }>(
      `insert into api_usage_log (day, at, requests, leads_saved)
       values ((now() at time zone 'America/Sao_Paulo')::date, '03:00', 9999, 0) returning id`,
    );

    try {
      await page.goto('/api/e2e/login?next=/');

      const alert = page.getByTestId('alert-over_budget');

      await expect(alert).toContainText('passou do orçamento');
      await expect(page.getByRole('region', { name: 'Prospecção' })).toContainText(
        'Acima do orçamento',
      );
    } finally {
      await query('delete from api_usage_log where id = $1', [row!.id]);
    }
  });
});
