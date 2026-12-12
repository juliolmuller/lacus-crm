import { expect, type Locator, type Page, test } from '@playwright/test';

import { query, removeLeads, seedDeals } from './db';

const stamp = (): string => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const created: string[] = [];

test.afterEach(async () => {
  await removeLeads(created.splice(0));
});

async function seed(
  names: string[],
  stage: null | string,
): Promise<Array<{ dealId?: string; id: string; name: string }>> {
  const rows = await seedDeals(names, stage);

  created.push(...rows.map((r) => r.id));

  return rows;
}

const column = (page: Page, stage: string): Locator =>
  page.getByRole('list', { name: `Cartões de ${stage}` });
const card = (page: Page, name: string): Locator =>
  page.getByRole('button', { name: new RegExp(`^${name}`) });
const cardIn = (page: Page, stage: string, name: string): Locator =>
  column(page, stage).getByRole('button', { name: new RegExp(`^${name}`) });
const moveBtn = (page: Page, stage: string, name: string): Locator =>
  column(page, stage).getByRole('button', { name: `Mover ${name} para…` });
const names = (list: Locator): Promise<string[]> =>
  list
    .locator('[aria-roledescription="cartão do funil"]')
    .evaluateAll((els) => els.map((e) => e.querySelector('p')!.textContent!));

async function moveVia(page: Page, name: string, stage: string): Promise<void> {
  await page.getByRole('button', { name: `Mover ${name} para…` }).click();
  await page.getByRole('menuitem', { name: stage, exact: true }).click();
}

async function openFunnel(page: Page): Promise<void> {
  await page.goto('/api/e2e/login?next=/funnel');
  await expect(page.getByRole('heading', { name: 'Funil', level: 1 })).toBeVisible();
}

/**
 * Drags with the mouse from the center of `from` to the center of `to`.
 */
async function mouseDrag(page: Page, from: Locator, to: Locator): Promise<void> {
  await from.scrollIntoViewIfNeeded();

  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;

  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 12, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 15 });
  await page.mouse.up();
}

test('the card shows the Claude session shortcut only with an http(s) link', async ({ page }) => {
  const s = stamp();
  const [a, b, c] = await seed(
    [`E2E Sessão A ${s}`, `E2E Sessão B ${s}`, `E2E Sessão C ${s}`],
    'to_diagnose',
  );
  const link = (name: string): Locator =>
    page.getByRole('link', { name: `Sessão do Claude de ${name}` });

  await query('update leads set session_url = $1 where id = $2', [
    'https://claude.ai/chat/e2e',
    a!.id,
  ]);
  await query('update leads set session_url = $1 where id = $2', ['javascript:alert(1)', b!.id]);
  // the link opens another tab: only the context route reaches the popup
  await page
    .context()
    .route('https://claude.ai/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '' }),
    );
  await openFunnel(page);

  const la = link(a!.name);

  await expect(la).toBeVisible();
  await expect(la).toHaveAttribute('href', 'https://claude.ai/chat/e2e');
  await expect(la).toHaveAttribute('target', '_blank');
  await expect(la).toHaveAttribute('rel', 'noopener noreferrer');

  const box = (await la.boundingBox())!;

  // 32 visual px (the 44 px touch area comes from a pseudo-element); the WCAG 2.5.8 floor is 24 px
  expect(box.width).toBeGreaterThanOrEqual(24);
  expect(box.height).toBeGreaterThanOrEqual(24);

  const popup = page.context().waitForEvent('page');

  await la.click();
  await (await popup).close();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // keyboard reachable: Tab leaves the draggable body straight to the shortcut
  await card(page, a!.name).focus();
  await page.keyboard.press('Tab');
  await expect(la).toBeFocused();
  await expect(link(b!.name)).toHaveCount(0);
  await expect(link(c!.name)).toHaveCount(0);
});

test('create a deal from the lead → move → win', async ({ page }) => {
  const [lead] = await seed([`E2E Funil ${stamp()}`], null);
  const statusOf = async (): Promise<string> =>
    (
      await query<{ contact_status: string }>('select contact_status from leads where id = $1', [
        lead!.id,
      ])
    )[0]!.contact_status;

  // seeded leads start at "A abordar", which the old rule would not have changed
  await query("update leads set contact_status = 'new' where id = $1", [lead!.id]);
  await page.goto(`/api/e2e/login?next=/leads/${lead!.id}`);
  await page.getByRole('tab', { name: 'Negociação' }).click();
  await page.getByRole('button', { name: 'Criar negociação' }).first().click();
  await expect(page).toHaveURL(/\/funnel\/[0-9a-f-]{36}$/);

  const main = page.getByRole('main');

  await expect(main.getByRole('heading', { level: 1, name: lead!.name })).toBeVisible();
  await expect(main.getByText('A diagnosticar · Aberta', { exact: true })).toBeVisible();
  await main.getByRole('link', { name: 'Funil' }).click();
  await expect(page).toHaveURL(/\/funnel$/);

  // the deal opened in A diagnosticar and the lead status did not change (#128)
  await expect(cardIn(page, 'A diagnosticar', lead!.name)).toBeVisible();
  expect(await statusOf()).toBe('new');

  await moveVia(page, lead!.name, 'Em negociação');
  await expect(page.getByText(/movida para Em negociação/)).toBeVisible();
  await expect(cardIn(page, 'Em negociação', lead!.name)).toBeVisible();
  expect(await statusOf()).toBe('negotiating');

  // Ganho requires the dialog (value and date)
  await moveVia(page, lead!.name, 'Ganho');

  const dialog = page.getByRole('dialog', { name: 'Negociação ganha' });

  await dialog.getByLabel('Valor final (R$)').fill('1.500,00');
  await dialog.getByRole('button', { name: 'Confirmar ganho' }).click();
  await expect(page.getByText(/virou cliente/)).toBeVisible();
  await expect(cardIn(page, 'Ganho', lead!.name)).toBeVisible();

  const [row] = await query<{ contact_status: string; status: string; value: string }>(
    `select d.status, d.value, l.contact_status from deals d join leads l on l.id = d.lead_id where l.id = $1`,
    [lead!.id],
  );

  expect(row).toEqual({ status: 'won', value: '1500.00', contact_status: 'client' });
});

test('mouse: dragging to another stage persists after reload', async ({ page, isMobile }) => {
  test.skip(isMobile, 'o arraste com mouse é do desktop; o celular tem o teste de toque');

  const [a] = await seed([`E2E Mouse ${stamp()}`], 'to_contact');

  await openFunnel(page);
  await mouseDrag(page, card(page, a!.name), column(page, 'Abordado'));
  await expect(page.getByText(/movida para Abordado/)).toBeVisible();
  await page.reload();
  await expect(cardIn(page, 'Abordado', a!.name)).toBeVisible();
  await expect(cardIn(page, 'A abordar', a!.name)).toHaveCount(0);

  const hist = await query('select 1 from deal_stage_history where deal_id = $1', [a!.dealId]);

  expect(hist.length).toBe(1); // the seed writes no history; only the move
});

test('keyboard: Space picks up, arrows move, Space drops (with a pt-BR announcement)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'atalho de teclado do desktop');

  const [a] = await seed([`E2E Teclado ${stamp()}`], 'talking');

  await openFunnel(page);

  const el = card(page, a!.name);

  await el.scrollIntoViewIfNeeded();
  await el.focus();
  await page.keyboard.press('Space');
  await expect(
    page.getByRole('status').filter({ hasText: new RegExp(`artão ${a!.name}`) }),
  ).toBeAttached();
  await page.waitForTimeout(300); // dnd-kit measures the columns after picking up
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(500);
  await page.keyboard.press('Space');
  await expect(page.getByText(/movida para/)).toBeVisible();
  await expect(card(page, a!.name)).toBeFocused();
  await page.reload();

  const [d] = await query<{ key: string }>(
    'select s.key from deals d join deal_stages s on s.id = d.stage_id where d.id = $1',
    [a!.dealId],
  );

  expect(d!.key).not.toBe('talking');
  await expect(page.getByRole('button', { name: new RegExp(`^${a!.name}`) })).toBeVisible();
});

test('touch (Pixel 7): a 250 ms long press reorders and the order survives the reload', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'emulação de toque só no projeto mobile');

  const tag = stamp();
  const rows = await seed(
    [`E2E Toque A ${tag}`, `E2E Toque B ${tag}`, `E2E Toque C ${tag}`],
    'negotiating',
  );

  await openFunnel(page);
  await page
    .getByRole('navigation', { name: 'Etapas' })
    .getByRole('button', { name: /Em negociação/ })
    .click();

  const list = column(page, 'Em negociação');

  await card(page, rows[2]!.name).scrollIntoViewIfNeeded();

  const c = (await card(page, rows[2]!.name).boundingBox())!;
  const a = (await card(page, rows[0]!.name).boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const x = c.x + c.width / 2;

  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y: c.y + c.height / 2 }],
  });
  await page.waitForTimeout(350); // long-press
  for (let i = 1; i <= 12; i++)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: c.y + c.height / 2 + ((a.y - c.y - 4) * i) / 12 }],
    });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect
    .poll(async () =>
      (await names(list)).filter((n) => n?.includes(tag)).map((n) => n!.match(/Toque (\w)/)![1]),
    )
    .toEqual(['C', 'A', 'B']);
  await page.waitForTimeout(500); // the action writes after the drop
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Etapas' })
    .getByRole('button', { name: /Em negociação/ })
    .click();

  const after = (await names(column(page, 'Em negociação'))).filter((n) => n?.includes(tag));

  expect(after.map((n) => n!.match(/Toque (\w)/)![1])).toEqual(['C', 'A', 'B']);
});

test('postponed deals are hidden by default, shown by the switch, and keep the postponement on move', async ({
  page,
}) => {
  const [a] = await seed([`E2E Adiada ${stamp()}`], 'to_diagnose');
  const sw = page.getByRole('switch', { name: 'Mostrar adiadas' });
  const snoozedUntil = async (): Promise<string> =>
    (
      await query<{ s: string }>('select snoozed_until::text as s from deals where id = $1', [
        a!.dealId,
      ])
    )[0]!.s;

  await query(
    "update deals set snoozed_until = (now() at time zone 'America/Sao_Paulo')::date + 30, snoozed_at = now() where id = $1",
    [a!.dealId],
  );
  await openFunnel(page);

  // default: hidden
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(card(page, a!.name)).toHaveCount(0);

  // on: in the URL, visible with the marker, survives a reload
  await sw.click();
  await expect(page).toHaveURL(/snoozed=true/);
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(cardIn(page, 'A diagnosticar', a!.name)).toBeVisible();
  await expect(cardIn(page, 'A diagnosticar', a!.name)).toContainText('Adiada até');
  await page.reload();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(cardIn(page, 'A diagnosticar', a!.name)).toBeVisible();

  // opening carries the parameter to the deal page, and the back link restores it
  await card(page, a!.name).click();
  await expect(page).toHaveURL(/\/funnel\/[0-9a-f-]{36}\?snoozed=true/);
  await page.getByRole('main').getByRole('link', { name: 'Funil' }).click();
  await expect(page).toHaveURL(/\/funnel\?snoozed=true/);
  await expect(sw).toHaveAttribute('aria-checked', 'true');

  // moving keeps the postponement
  const before = await snoozedUntil();

  await moveVia(page, a!.name, 'Abordado');
  await expect(page.getByText(/movida para Abordado/)).toBeVisible(); // the move is persisted
  await expect(cardIn(page, 'Abordado', a!.name)).toBeVisible();
  await page.reload();
  await expect(cardIn(page, 'Abordado', a!.name)).toContainText('Adiada até');
  expect(await snoozedUntil()).toBe(before);

  // off: the parameter goes away and the card is hidden
  await sw.click();
  await expect(page).not.toHaveURL(/snoozed=/);
  await expect(card(page, a!.name)).toHaveCount(0);
});

test('a simulated server error undoes the move and warns', async ({ page }) => {
  const [a] = await seed([`E2E Erro ${stamp()}`], 'to_diagnose');

  await openFunnel(page);
  await page.route('**/funnel', (route) =>
    route.request().method() === 'POST' ? route.abort('failed') : route.continue(),
  );
  await moveVia(page, a!.name, 'Abordado');
  await expect(page.getByText(/Sem conexão/)).toBeVisible();
  await expect(cardIn(page, 'A diagnosticar', a!.name)).toBeVisible();
  await expect(moveBtn(page, 'A diagnosticar', a!.name)).toBeFocused();
  await expect(cardIn(page, 'Abordado', a!.name)).toHaveCount(0);
  await page.unroute('**/funnel');
  await page.reload();
  await expect(cardIn(page, 'A diagnosticar', a!.name)).toBeVisible();
});

test('Perdido with "Não contatar" flags the lead and Desfazer reverts a move', async ({ page }) => {
  const [a, b] = await seed([`E2E Perda ${stamp()}`, `E2E Volta ${stamp()}`], 'to_diagnose');

  await openFunnel(page);
  await moveVia(page, a!.name, 'Perdido');

  const dialog = page.getByRole('dialog', { name: 'Negociação perdida' });

  await dialog.getByLabel('Motivo').selectOption('Não contatar');
  await dialog.getByLabel('Detalhes (opcional)').fill('pediu para parar');
  await dialog.getByRole('button', { name: 'Confirmar perda' }).click();
  await expect(page.getByText('Negociação marcada como perdida')).toBeVisible();
  await expect
    .poll(
      async () =>
        (
          await query<{ do_not_contact: boolean }>(
            'select do_not_contact from leads where id = $1',
            [a!.id],
          )
        )[0]!.do_not_contact,
    )
    .toBe(true);
  // wait for the Perdido refresh: it arriving with the other card's menu open closes it
  await expect(cardIn(page, 'Perdido', a!.name)).toBeVisible();

  await moveVia(page, b!.name, 'A abordar');
  await expect(cardIn(page, 'A abordar', b!.name)).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(cardIn(page, 'A diagnosticar', b!.name)).toBeVisible();
  await expect(cardIn(page, 'A abordar', b!.name)).toHaveCount(0);
  // Desfazer was clicked with the mouse: the focus was on the toast and is not pulled to the card
  await page.waitForLoadState('networkidle'); // the persist refresh has already finished: a negative assertion cannot pass too early
  await expect(moveBtn(page, 'A diagnosticar', b!.name)).not.toBeFocused();
  await expect(card(page, b!.name)).not.toBeFocused();
});

test('keyboard: moving through the menu leaves the focus on the card in the new column', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'atalho de teclado do desktop');

  const [a] = await seed([`E2E Foco ${stamp()}`], 'to_diagnose');

  await openFunnel(page);

  const trigger = moveBtn(page, 'A diagnosticar', a!.name);
  const menu = page.getByRole('menu');

  await trigger.focus();
  await page.keyboard.press('Enter');
  await menu.getByRole('menuitem', { name: 'Abordado', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(cardIn(page, 'Abordado', a!.name)).toBeVisible();
  await expect(moveBtn(page, 'Abordado', a!.name)).toBeFocused();
  await expect(page.locator('body')).not.toBeFocused();

  // the menu follows the column the card is in, even before the server answers
  await page.keyboard.press('Enter');

  const labels = await menu.getByRole('menuitem').allTextContents();

  expect(labels).toContain('A diagnosticar');
  expect(labels).not.toContain('Abordado');
});

test('Ganho/Perdido through the menu: canceling and confirming give the focus back to the card', async ({
  page,
}) => {
  const [a] = await seed([`E2E FocoGanho ${stamp()}`], 'to_diagnose');

  await openFunnel(page);
  await moveVia(page, a!.name, 'Perdido');
  await page
    .getByRole('dialog', { name: 'Negociação perdida' })
    .getByRole('button', { name: 'Cancelar' })
    .click();
  await expect(moveBtn(page, 'A diagnosticar', a!.name)).toBeFocused();

  await moveVia(page, a!.name, 'Ganho');

  const dialog = page.getByRole('dialog', { name: 'Negociação ganha' });

  await dialog.getByLabel('Valor final (R$)').fill('1500');
  await dialog.getByRole('button', { name: 'Confirmar ganho' }).click();
  await expect(page.getByText(/virou cliente/)).toBeVisible();
  await expect(moveBtn(page, 'Ganho', a!.name)).toBeFocused();
});

test('keyboard: the "Mover para…" menu opens, navigates and closes giving the focus back', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'atalho de teclado do desktop');

  const [a] = await seed([`E2E Menu ${stamp()}`], 'to_diagnose');

  await openFunnel(page);

  const trigger = page.getByRole('button', { name: `Mover ${a!.name} para…` });
  const menu = page.getByRole('menu');
  const items = menu.getByRole('menuitem');

  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(items.first()).toBeFocused();

  const stages = await page
    .getByRole('list', { name: /^Cartões de / })
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')!.replace('Cartões de ', '')));

  expect(await items.allTextContents()).toEqual(stages.filter((s) => s !== 'A diagnosticar'));

  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('Home');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // Tab closes the menu and goes on from the button, without throwing the focus out of the page
  await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(menu).toHaveCount(0);
  await expect(page.locator('body')).not.toBeFocused();
  await expect(trigger).not.toBeFocused();

  await trigger.focus();
  await page.keyboard.press('Space');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/movida para /)).toBeVisible();
});

test('the move button neither opens the detail nor drags', async ({ page }) => {
  const [a] = await seed([`E2E Sem Detalhe ${stamp()}`], 'to_diagnose');

  await openFunnel(page);
  await page.getByRole('button', { name: `Mover ${a!.name} para…` }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.getByRole('heading', { name: 'Funil', level: 1 }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page).not.toHaveURL(/deal=/);
  await expect(page).toHaveURL(/\/funnel(\?|$)/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(cardIn(page, 'A diagnosticar', a!.name)).toBeVisible();

  await moveVia(page, a!.name, 'Em negociação');
  await expect(page).not.toHaveURL(/deal=/);
  await expect(page).toHaveURL(/\/funnel(\?|$)/);
});

test.describe('deal page', () => {
  const dealUrl = /\/funnel\/[0-9a-f-]{36}$/;

  test('a card click opens the page with the title as the only h1 and no dialog', async ({
    page,
  }) => {
    const [a] = await seed([`E2E Pagina ${stamp()}`], 'to_diagnose');

    await openFunnel(page);
    await card(page, a!.name).click();
    await expect(page).toHaveURL(new RegExp(`/funnel/${a!.dealId}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1, name: a!.name })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('the legacy ?deal= link redirects to the page', async ({ page }) => {
    const [a] = await seed([`E2E Legado ${stamp()}`], 'to_diagnose');

    await page.goto(`/api/e2e/login?next=/funnel?deal=${a!.dealId}`);
    await expect(page).toHaveURL(new RegExp(`/funnel/${a!.dealId}$`));
    await expect(page.getByRole('heading', { level: 1, name: a!.name })).toBeVisible();
  });

  // the hyphen-only id has the length and the alphabet of a uuid, but Postgres rejects it
  for (const id of [
    '00000000-0000-4000-8000-000000000000',
    'not-a-uuid',
    '------------------------------------',
  ]) {
    test(`shows not found for ${id}`, async ({ page }) => {
      await page.goto(`/api/e2e/login?next=/funnel/${id}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Negociação' })).toBeVisible();
      await expect(page.getByText('Negociação não encontrada')).toBeVisible();
    });
  }

  test('the back link returns to the board', async ({ page }) => {
    const [a] = await seed([`E2E Volta ${stamp()}`], 'to_diagnose');

    await page.goto(`/api/e2e/login?next=/funnel/${a!.dealId}`);
    await page.getByRole('main').getByRole('link', { name: 'Funil' }).click();
    await expect(page.getByRole('heading', { name: 'Funil', level: 1 })).toBeVisible();
    await expect(cardIn(page, 'A diagnosticar', a!.name)).toBeVisible();
  });

  test('the navigation marks Funil as current', async ({ page }) => {
    const [a] = await seed([`E2E Nav ${stamp()}`], 'to_diagnose');

    await openFunnel(page);
    await card(page, a!.name).click();
    await expect(page).toHaveURL(dealUrl);

    // the sidebar on desktop, the bottom nav on mobile: only one of them is visible
    const current = page
      .getByRole('navigation')
      .getByRole('link', { name: 'Funil' })
      .locator('visible=true');

    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute('aria-current', 'page');
  });

  test('opening the postpone dialog shows a single backdrop', async ({ page }) => {
    const [a] = await seed([`E2E Backdrop ${stamp()}`], 'to_diagnose');

    await page.goto(`/api/e2e/login?next=/funnel/${a!.dealId}`);
    await page.getByRole('button', { name: 'Adiar negociação' }).click();
    await expect(page.getByRole('dialog', { name: 'Adiar negociação' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
  });
});

test('the menu fits the window and is not clipped by the column', async ({ page }) => {
  const [a] = await seed([`E2E Janela ${stamp()}`], 'to_diagnose');

  await openFunnel(page);
  await page.getByRole('button', { name: `Mover ${a!.name} para…` }).click();

  const menu = page.getByRole('menu');

  await expect(menu).toBeVisible();

  const box = (await menu.boundingBox())!;
  const view = page.viewportSize()!;

  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width);
  expect(box.y + box.height).toBeLessThanOrEqual(view.height);
  await expect(menu.getByRole('menuitem').last()).toBeInViewport();
});

/**
 * Simulates leaving the tab and coming back: visibilitychange (hidden →
 * visible) and focus.
 */
async function refocus(page: Page): Promise<void> {
  await page.evaluate(() => {
    const set = (v: string): void => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    };

    set('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    set('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
  });
}

/**
 * Time for an unwanted refresh to show up before a negative assertion ("nothing
 * changed"): it only protects those assertions, it synchronizes nothing.
 */
const QUIET_MS = 1000;

const rename = (id: string, name: string): Promise<unknown> =>
  query('update leads set name = $1 where id = $2', [name, id]);

test.describe('refresh on returning to the tab', () => {
  test('shows what changed outside the page, without interaction', async ({ page }) => {
    const s = stamp();
    const [a, b] = await seed([`E2E Foco A ${s}`, `E2E Foco B ${s}`], 'to_diagnose');

    await openFunnel(page);
    await expect(cardIn(page, 'A diagnosticar', a!.name)).toBeVisible();

    await rename(a!.id, `E2E Foco Novo ${s}`);
    await query(
      `update deals set stage_id = (select id from deal_stages where key = 'to_contact') where id = $1`,
      [b!.dealId],
    );
    // SSR already shows the cards before hydration: a signal sent too early is lost
    // (nobody was listening yet), so it repeats until the hook answers
    await expect(async () => {
      await refocus(page);
      await expect(card(page, `E2E Foco Novo ${s}`)).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 30_000 });
    await expect(cardIn(page, 'A abordar', b!.name)).toBeVisible();
  });

  test('does not refresh during a drag and refreshes on drop', async ({ page, isMobile }) => {
    test.skip(isMobile, 'arrasto com mouse só no desktop');

    const s = stamp();
    const [a, b] = await seed([`E2E Arrasto A ${s}`, `E2E Arrasto B ${s}`], 'to_diagnose');

    await openFunnel(page);

    const box = (await card(page, a!.name).boundingBox())!;

    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2 + 20, { steps: 4 });
    await rename(b!.id, `E2E Arrasto Novo ${s}`);
    await refocus(page);
    await page.waitForTimeout(QUIET_MS);
    await expect(card(page, b!.name)).toBeVisible();
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(card(page, `E2E Arrasto Novo ${s}`)).toBeVisible();
  });

  test('does not refresh with the Ganho dialog open and refreshes on close', async ({ page }) => {
    const s = stamp();
    const [a, b] = await seed([`E2E Dialogo A ${s}`, `E2E Dialogo B ${s}`], 'to_diagnose');

    await openFunnel(page);
    await moveVia(page, a!.name, 'Ganho');

    const dialog = page.getByRole('dialog', { name: 'Negociação ganha' });

    await expect(dialog).toBeVisible();
    await rename(b!.id, `E2E Dialogo Novo ${s}`);
    await refocus(page);
    await page.waitForTimeout(QUIET_MS);
    await expect(page.getByText(b!.name)).toHaveCount(1);
    await expect(page.getByText(`E2E Dialogo Novo ${s}`)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(card(page, `E2E Dialogo Novo ${s}`)).toBeVisible();
  });

  // There is no drawer anymore: the board, which owns the refresh on focus, is not
  // mounted on the deal page, so typed text is safe.
  test('the deal page keeps typed text when the tab regains focus', async ({ page }) => {
    const s = stamp();
    const [a, b] = await seed([`E2E Drawer A ${s}`, `E2E Drawer B ${s}`], 'to_diagnose');

    await page.goto(`/api/e2e/login?next=/funnel/${a!.dealId}`);

    const title = page.getByLabel('Título');

    await expect(title).toBeVisible();
    await title.fill('Texto digitado');
    await query('update deals set title = $1, updated_at = now() where id = $2', [
      'Título externo',
      a!.dealId,
    ]);
    await rename(b!.id, `E2E Drawer Novo ${s}`);
    await refocus(page);
    await page.waitForTimeout(QUIET_MS);
    await expect(title).toHaveValue('Texto digitado');
    await page.getByRole('main').getByRole('link', { name: 'Funil' }).click();
    await expect(card(page, `E2E Drawer Novo ${s}`)).toBeVisible();
  });

  test('mobile: keeps the current stage after refreshing', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'só no mobile');

    const s = stamp();
    const [a] = await seed([`E2E Scroll ${s}`], 'to_diagnose');

    await openFunnel(page);

    const pill = page.getByRole('navigation', { name: 'Etapas' }).getByRole('button').nth(2);

    await pill.click();
    await expect(pill).toHaveAttribute('aria-current', 'true');
    await page.waitForTimeout(500);

    const left = (): Promise<number> =>
      page.evaluate(() => {
        let el: HTMLElement | null = document.querySelector('section[id^="col-"]');

        while (el && el.scrollWidth <= el.clientWidth) el = el.parentElement;

        return el?.scrollLeft ?? 0;
      });
    const before = await left();

    await rename(a!.id, `E2E Scroll Novo ${s}`);
    await refocus(page);
    await expect(page.getByText(`E2E Scroll Novo ${s}`)).toHaveCount(1);
    expect(Math.abs((await left()) - before)).toBeLessThanOrEqual(2);
    await expect(pill).toHaveAttribute('aria-current', 'true');
  });
});

test.describe('postpone deal', () => {
  const today = (): string =>
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());

  async function openDeal(page: Page, dealId: string): Promise<void> {
    await page.goto(`/api/e2e/login?next=/funnel/${dealId}`);
    await expect(page.getByRole('button', { name: 'Adiar negociação' })).toBeVisible();
  }

  async function seedWithReminder(): Promise<{ dealId: string; leadId: string }> {
    const [row] = await seed([`E2E Adiar ${stamp()}`], 'to_diagnose');

    await query(
      "insert into reminders (lead_id, deal_id, title, due_at) values ($1, $2, 'E2E lembrete', now() + interval '2 days')",
      [row!.id, row!.dealId],
    );

    return { dealId: row!.dealId!, leadId: row!.id };
  }

  const snoozedUntil = async (dealId: string): Promise<null | string> =>
    (
      await query<{ s: null | string }>(
        "select to_char(snoozed_until, 'YYYY-MM-DD') as s from deals where id = $1",
        [dealId],
      )
    )[0]!.s;

  const dueAt = async (leadId: string): Promise<number> =>
    new Date(
      (
        await query<{ due_at: Date }>('select due_at from reminders where lead_id = $1', [leadId])
      )[0]!.due_at,
    ).getTime();

  const postpone = (dealId: string): Promise<Array<Record<string, unknown>>> =>
    query('update deals set snoozed_until = current_date + 10, snoozed_at = now() where id = $1', [
      dealId,
    ]);

  test('postpones with a quick choice and moves the reminder', async ({ page }) => {
    const { dealId, leadId } = await seedWithReminder();
    const before = await dueAt(leadId);

    await openDeal(page, dealId);
    await page.getByRole('button', { name: 'Adiar negociação' }).click();

    const dialog = page.getByRole('dialog', { name: 'Adiar negociação' });

    await expect(dialog.getByText(/serão movidos para a nova data/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Em 1 semana' }).click();
    await dialog.getByRole('button', { name: 'Adiar', exact: true }).click();
    await expect(page.getByText(/1 lembrete movido/)).toBeVisible();
    await expect(page.getByRole('status').getByText(/Adiada até/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Alterar data' })).toBeFocused();
    expect(await snoozedUntil(dealId)).not.toBeNull();
    expect(await dueAt(leadId)).toBeGreaterThan(before);
  });

  test('rejects an empty, current or too-far date', async ({ page }) => {
    const { dealId } = await seedWithReminder();

    await openDeal(page, dealId);
    await page.getByRole('button', { name: 'Adiar negociação' }).click();

    const dialog = page.getByRole('dialog', { name: 'Adiar negociação' });
    const input = dialog.getByLabel('Data de retomada');
    const submit = dialog.getByRole('button', { name: 'Adiar', exact: true });

    await submit.click();
    await expect(dialog.getByText('Informe a data de retomada.')).toBeVisible();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(await snoozedUntil(dealId)).toBeNull();

    await input.fill(today());
    await submit.click();
    await expect(dialog.getByText('A data de retomada precisa ser depois de hoje.')).toBeVisible();

    await input.fill(`${Number(today().slice(0, 4)) + 2}${today().slice(4)}`);
    await submit.click();
    await expect(dialog.getByText(/no máximo daqui a um ano/)).toBeVisible();
    expect(await snoozedUntil(dealId)).toBeNull();
  });

  test('changes the resume date of a postponed deal', async ({ page }) => {
    const { dealId } = await seedWithReminder();

    await postpone(dealId);

    const old = await snoozedUntil(dealId);

    await page.goto(`/api/e2e/login?next=/funnel/${dealId}`);
    await expect(page.getByText(/Adiada até/)).toBeVisible();
    await page.getByRole('button', { name: 'Alterar data' }).click();

    const dialog = page.getByRole('dialog', { name: 'Alterar data de retomada' });

    await expect(dialog.getByLabel('Data de retomada')).toHaveValue(old!);
    await dialog.getByRole('button', { name: 'Em 1 mês' }).click();
    await dialog.getByRole('button', { name: 'Salvar data' }).click();
    await expect(page.getByText(/Negociação adiada até/)).toBeVisible();
    await expect.poll(() => snoozedUntil(dealId)).not.toBe(old);
  });

  test('reactivates now without touching reminders', async ({ page }) => {
    const { dealId, leadId } = await seedWithReminder();

    await postpone(dealId);

    const before = await dueAt(leadId);

    await page.goto(`/api/e2e/login?next=/funnel/${dealId}`);
    await page.getByRole('button', { name: 'Reativar agora' }).click();
    await expect(page.getByText('Negociação reativada.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Adiar negociação' })).toBeVisible();
    await expect(page.getByText(/Adiada até/)).toHaveCount(0);
    expect(await snoozedUntil(dealId)).toBeNull();
    expect(await dueAt(leadId)).toBe(before);
  });

  for (const status of ['won', 'lost'] as const) {
    test(`offers nothing on a ${status} deal`, async ({ page }) => {
      const [row] = await seed([`E2E Adiar ${status} ${stamp()}`], 'to_diagnose');

      await query('update deals set status = $2 where id = $1', [row!.dealId, status]);
      await page.goto(`/api/e2e/login?next=/funnel/${row!.dealId}`);
      await expect(page.getByRole('heading', { name: 'Dados' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Adiar negociação' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Reativar agora' })).toHaveCount(0);
      await expect(page.getByText(/Adiada até/)).toHaveCount(0);
    });
  }

  test('a canceled draft does not come back when the dialog reopens', async ({ page }) => {
    const { dealId } = await seedWithReminder();

    await openDeal(page, dealId);

    const trigger = page.getByRole('button', { name: 'Adiar negociação' });

    await trigger.click();

    const dialog = page.getByRole('dialog', { name: 'Adiar negociação' });

    await dialog.getByRole('button', { name: 'Em 1 semana' }).click();
    await expect(dialog.getByLabel('Data de retomada')).not.toHaveValue('');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(dialog.getByLabel('Data de retomada')).toHaveValue('');
    expect(await snoozedUntil(dealId)).toBeNull();
  });

  test('Esc closes the dialog and focus returns to the trigger', async ({ page }) => {
    const { dealId } = await seedWithReminder();

    await openDeal(page, dealId);
    await page.getByRole('button', { name: 'Adiar negociação' }).click();
    await expect(page.getByRole('dialog', { name: 'Adiar negociação' })).toBeVisible();
    await expect(page.getByLabel('Data de retomada')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Adiar negociação' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Adiar negociação' })).toBeFocused();
  });
});
