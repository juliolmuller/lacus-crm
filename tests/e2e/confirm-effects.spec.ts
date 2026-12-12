import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';

import { query, removeLeads, seedDeals } from './db';

// The `ask` mode is a global setting: serial and restored after each test.
test.describe.configure({ mode: 'serial' });

const stamp = (): string => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const created: string[] = [];
const modes = (o: string, i: string, stage: string): string =>
  JSON.stringify({ interactionOutbound: o, interactionInbound: i, stageLeadStatus: stage });
const setModes = (o: string, i: string, stage = 'auto'): Promise<unknown[]> =>
  query(
    `insert into settings (key, value) values ('status_automation', $1::jsonb)
     on conflict (key) do update set value = excluded.value`,
    [modes(o, i, stage)],
  );

test.beforeEach(() => setModes('ask', 'ask'));
test.afterEach(async () => {
  await setModes('ask', 'ask'); // os testes de "lembrar" gravam auto/off: não vazar para outros specs
  await removeLeads(created.splice(0));
});

async function seedLead(name: string, stage: null | string = 'contacted'): Promise<string> {
  const [row] = await seedDeals([name], stage);

  created.push(row!.id);

  return row!.id;
}

const state = async (
  leadId: string,
): Promise<{ interactions: string; stage: string; status: string }> =>
  (
    await query<{ interactions: string; stage: string; status: string }>(
      `select l.contact_status as status,
              (select s.key from deals d join deal_stages s on s.id = d.stage_id where d.lead_id = l.id) as stage,
              (select count(*)::text from interactions i where i.lead_id = l.id) as interactions
       from leads l where l.id = $1`,
      [leadId],
    )
  )[0]!;

const mode = async (
  key: 'interactionInbound' | 'interactionOutbound' | 'stageLeadStatus',
): Promise<string> =>
  (
    await query<{ m: string }>(
      "select value->>$1 as m from settings where key = 'status_automation'",
      [key],
    )
  )[0]!.m;

async function fill(
  page: Page,
  leadId: string,
  o: { direction?: string; summary: string; type?: string },
): Promise<void> {
  await page.goto(`/api/e2e/login?next=/leads/${leadId}`);
  await page.getByRole('tab', { name: /Interações/ }).click();
  await page.getByLabel('Tipo').selectOption(o.type ?? 'whatsapp');
  await page.getByLabel('Direção').selectOption(o.direction ?? 'inbound');
  await page.getByRole('textbox', { name: 'Resumo', exact: true }).fill(o.summary);
  await page.getByRole('button', { name: 'Registrar interação' }).click();
}

const confirmDialog = (page: Page): ReturnType<Page['getByRole']> =>
  page.getByRole('dialog', { name: 'Aplicar as mudanças desta interação?' });

test('inbound in ask lists the changes, focuses "Aplicar" and applies', async ({ page }) => {
  const id = await seedLead(`E2E Confirmar ${stamp()}`);

  await fill(page, id, { summary: 'Respondeu' });

  const d = confirmDialog(page);

  await expect(d.getByText('Mover a negociação de Abordado para Em conversa')).toBeVisible();
  await expect(d.getByText('Alterar o status do lead de A abordar para Respondeu')).toBeVisible();
  await expect(d.getByRole('button', { name: 'Aplicar mudanças' })).toBeFocused();

  const { violations } = await new AxeBuilder({ page }).include('dialog[open]').analyze();

  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);

  await d.getByRole('button', { name: 'Aplicar mudanças' }).click();
  await expect(page.getByText(/^Interação registrada/).last()).toBeVisible();
  expect(await state(id)).toEqual({ interactions: '1', stage: 'talking', status: 'replied' });
});

test('deal page: the effects dialog opens over the inline form with a single backdrop', async ({
  page,
}) => {
  const [row] = await seedDeals([`E2E Inline ${stamp()}`], 'contacted');

  created.push(row!.id);
  await page.goto(`/api/e2e/login?next=/funnel/${row!.dealId}`);

  const trigger = page.getByRole('button', { name: 'Registrar interação', exact: true });

  await trigger.click();
  await page.getByLabel('Direção').selectOption('inbound');
  await page.getByRole('textbox', { name: 'Resumo', exact: true }).fill('Respondeu inline');
  await page.getByRole('button', { name: 'Salvar interação' }).click();
  await expect(confirmDialog(page)).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(1);

  // Escape closes the dialog only: the inline panel stays open
  await page.keyboard.press('Escape');
  await expect(confirmDialog(page)).toHaveCount(0);
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  expect((await state(row!.id)).interactions).toBe('0');

  await page.getByRole('button', { name: 'Salvar interação' }).click();
  await confirmDialog(page).getByRole('button', { name: 'Aplicar mudanças' }).click();
  await expect(page.getByText(/^Interação registrada/).last()).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect((await state(row!.id)).interactions).toBe('1');
});

// A dialog inside a collapsed (`display: none`) panel is invisible yet modal: the panel must stay
// open while the interaction is being saved, whichever way the owner tries to collapse it.
for (const way of ['Escape', 'the trigger'] as const) {
  test(`deal page: ${way} does not collapse the form while the effects preview is in flight`, async ({
    page,
  }) => {
    const [row] = await seedDeals([`E2E Busy ${stamp()}`], 'contacted');

    created.push(row!.id);
    await page.goto(`/api/e2e/login?next=/funnel/${row!.dealId}`);

    const trigger = page.getByRole('button', { name: 'Registrar interação', exact: true });
    const summary = page.getByRole('textbox', { name: 'Resumo', exact: true });

    await trigger.click();
    await page.getByLabel('Direção').selectOption('inbound');
    await summary.fill('Respondeu devagar');

    // slow Server Actions: the dialog only opens once the preview answers
    await page.route(/\/funnel\//, async (route) => {
      if (route.request().headers()['next-action']) await new Promise((r) => setTimeout(r, 1500));

      await route.continue();
    });
    await page.getByRole('button', { name: 'Salvar interação' }).click();

    if (way === 'Escape') {
      await summary.focus();
      await page.keyboard.press('Escape');
    } else {
      await trigger.click();
    }

    await expect(confirmDialog(page)).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await confirmDialog(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(confirmDialog(page)).toHaveCount(0);
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect((await state(row!.id)).interactions).toBe('0');
  });
}

test('"Só registrar" records the interaction without touching the stage or the status', async ({
  page,
}) => {
  const id = await seedLead(`E2E Só registrar ${stamp()}`);

  await fill(page, id, { summary: 'Respondeu' });
  await confirmDialog(page).getByRole('button', { name: 'Só registrar a interação' }).click();
  await expect(page.getByText(/^Interação registrada/).last()).toBeVisible();
  expect(await state(id)).toEqual({ interactions: '1', stage: 'contacted', status: 'to_contact' });
});

test('Esc cancels and records nothing', async ({ page }) => {
  const id = await seedLead(`E2E Cancelar ${stamp()}`);

  await fill(page, id, { summary: 'Respondeu' });
  await expect(confirmDialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(confirmDialog(page)).toHaveCount(0);
  expect(await state(id)).toEqual({ interactions: '0', stage: 'contacted', status: 'to_contact' });
});

test('"Não mostrar novamente" with Aplicar stores auto and the dialog goes away', async ({
  page,
}) => {
  const [a, b] = [
    await seedLead(`E2E Lembrar A ${stamp()}`),
    await seedLead(`E2E Lembrar B ${stamp()}`),
  ];

  await fill(page, a, { summary: 'Respondeu A' });
  await confirmDialog(page).getByLabel('Não mostrar esta mensagem novamente').check();
  await confirmDialog(page).getByRole('button', { name: 'Aplicar mudanças' }).click();
  await expect(page.getByText(/^Interação registrada/).last()).toBeVisible();
  expect(await mode('interactionInbound')).toBe('auto');
  expect(await mode('interactionOutbound')).toBe('ask');

  await fill(page, b, { summary: 'Respondeu B' });
  await expect(page.getByText(/^Interação registrada/).last()).toBeVisible();
  await expect(confirmDialog(page)).toHaveCount(0);
  expect(await state(b)).toEqual({ interactions: '1', stage: 'talking', status: 'replied' });
});

test('"Não mostrar novamente" with Só registrar stores off and nothing is applied afterwards', async ({
  page,
}) => {
  const [a, b] = [await seedLead(`E2E Off A ${stamp()}`), await seedLead(`E2E Off B ${stamp()}`)];

  await fill(page, a, { summary: 'Respondeu A' });
  await confirmDialog(page).getByLabel('Não mostrar esta mensagem novamente').check();
  await confirmDialog(page).getByRole('button', { name: 'Só registrar a interação' }).click();
  await expect(page.getByText(/^Interação registrada/).last()).toBeVisible();
  expect(await mode('interactionInbound')).toBe('off');

  await fill(page, b, { summary: 'Respondeu B' });
  await expect(page.getByText(/^Interação registrada/).last()).toBeVisible();
  await expect(confirmDialog(page)).toHaveCount(0);
  expect(await state(b)).toEqual({ interactions: '1', stage: 'contacted', status: 'to_contact' });
});

test('a note and an inbound with nothing to change do not open the dialog', async ({ page }) => {
  const id = await seedLead(`E2E Sem diálogo ${stamp()}`);

  await fill(page, id, { type: 'note', direction: 'internal', summary: 'Anotação' });
  await expect(page.getByText(/^Interação registrada/).last()).toBeVisible();
  await expect(confirmDialog(page)).toHaveCount(0);

  const done = await seedLead(`E2E Já em conversa ${stamp()}`, 'talking');

  await query("update leads set contact_status = 'replied' where id = $1", [done]);
  await fill(page, done, { summary: 'Respondeu de novo' });
  await expect(page.getByText(/^Interação registrada/).last()).toBeVisible();
  await expect(confirmDialog(page)).toHaveCount(0);
});

test('"Registrar como abordado?" goes through the confirmation', async ({ page }) => {
  const id = await seedLead(`E2E Abordado ${stamp()}`, 'to_contact');

  await query("update leads set phone_e164 = '5541999990000' where id = $1", [id]);
  await page.addInitScript(() => {
    window.open = () => null;
  });
  await page.goto(`/api/e2e/login?next=/leads/${id}`);

  const msg = page.getByLabel('Mensagem');

  if (await msg.count()) await msg.selectOption('');

  await page.getByRole('button', { name: 'WhatsApp', exact: true }).click();
  await page.getByRole('button', { name: 'Registrar', exact: true }).click();
  await confirmDialog(page).getByRole('button', { name: 'Aplicar mudanças' }).click();
  await expect(page.getByText('Abordagem registrada')).toBeVisible();
  expect(await state(id)).toEqual({ interactions: '1', stage: 'contacted', status: 'contacted' });
});

test('completing a reminder with an interaction confirms; canceling keeps the reminder open', async ({
  page,
}) => {
  const tag = stamp();
  const id = await seedLead(`E2E Lembrete ${tag}`);

  await query(
    "insert into reminders (lead_id, title, due_at) values ($1, $2, now() - interval '1 hour')",
    [id, `Retorno ${tag}`],
  );
  await page.goto('/api/e2e/login?next=/reminders?tab=overdue');
  await page
    .getByTestId('reminder')
    .filter({ hasText: `Retorno ${tag}` })
    .getByRole('button', { name: 'Concluir' })
    .click();

  const complete = page.getByRole('dialog', { name: `Concluir: Retorno ${tag}` });

  await complete.getByLabel('Registrar uma interação junto').check();
  await complete.getByLabel('Direção').selectOption('inbound');
  await complete.getByLabel('Resumo').fill(`Respondeu ${tag}`);
  await complete.getByRole('button', { name: 'Concluir', exact: true }).click();
  await expect(confirmDialog(page)).toBeVisible();
  await confirmDialog(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirmDialog(page)).toHaveCount(0);
  await expect(complete).toBeVisible();
  expect((await state(id)).interactions).toBe('0');
});

// --- #34: lead status when moving the deal (stageLeadStatus in ask) ---

const statusDialog = (page: Page): ReturnType<Page['getByRole']> =>
  page.getByRole('dialog', { name: 'Atualizar o status do lead?' });
const cardIn = (page: Page, stage: string, name: string): Locator =>
  page
    .getByRole('list', { name: `Cartões de ${stage}` })
    .getByRole('button', { name: new RegExp(`^${name}`) });

async function openFunnel(page: Page): Promise<void> {
  await page.goto('/api/e2e/login?next=/funnel');
  await expect(page.getByRole('heading', { name: 'Funil', level: 1 })).toBeVisible();
}

async function moveVia(page: Page, name: string, stage: string): Promise<void> {
  await page.getByRole('button', { name: `Mover ${name} para…` }).click();
  await page.getByRole('menuitem', { name: stage, exact: true }).click();
}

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

async function seedMove(
  page: Page,
  tag: string,
  stage = 'ask',
): Promise<{ id: string; name: string }> {
  const name = `E2E Mover ${tag} ${stamp()}`;
  const id = await seedLead(name);

  await setModes('ask', 'ask', stage);
  await openFunnel(page);

  return { id, name };
}

test('ask: moving to a stage that changes the status asks and "Atualizar" applies', async ({
  page,
}) => {
  const { id, name } = await seedMove(page, 'Atualizar');

  await moveVia(page, name, 'Em conversa');

  const d = statusDialog(page);

  await expect(d.getByText('Alterar o status do lead de A abordar para Respondeu')).toBeVisible();
  await expect(d.getByRole('button', { name: 'Atualizar status do lead' })).toBeFocused();

  const { violations } = await new AxeBuilder({ page }).include('dialog[open]').analyze();

  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);

  await d.getByRole('button', { name: 'Atualizar status do lead' }).click();
  await expect(d).toHaveCount(0);
  await expect(cardIn(page, 'Em conversa', name)).toBeVisible();
  await expect
    .poll(async () => await state(id))
    .toMatchObject({ stage: 'talking', status: 'replied' });
  expect(await mode('stageLeadStatus')).toBe('ask');
});

test('ask: "Só mover a negociação" keeps the status', async ({ page }) => {
  const { id, name } = await seedMove(page, 'Só mover');

  await moveVia(page, name, 'Em conversa');
  await statusDialog(page).getByRole('button', { name: 'Só mover a negociação' }).click();
  await expect(statusDialog(page)).toHaveCount(0);
  await expect(cardIn(page, 'Em conversa', name)).toBeVisible();
  expect(await state(id)).toMatchObject({ stage: 'talking', status: 'to_contact' });
});

test('ask: Esc counts as only moving and does not store the mode', async ({ page }) => {
  const { id, name } = await seedMove(page, 'Esc');

  await moveVia(page, name, 'Em conversa');
  await expect(statusDialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(statusDialog(page)).toHaveCount(0);
  expect(await state(id)).toMatchObject({ stage: 'talking', status: 'to_contact' });
  expect(await mode('stageLeadStatus')).toBe('ask');
});

test('ask: "Não mostrar novamente" with Atualizar stores auto and the next move happens without asking', async ({
  page,
}) => {
  const { id, name } = await seedMove(page, 'Auto');

  await moveVia(page, name, 'Em conversa');
  await statusDialog(page).getByLabel('Não mostrar esta mensagem novamente').check();
  await statusDialog(page).getByRole('button', { name: 'Atualizar status do lead' }).click();
  await expect(cardIn(page, 'Em conversa', name)).toBeVisible();
  await expect.poll(() => mode('stageLeadStatus')).toBe('auto');

  await moveVia(page, name, 'Em negociação');
  await expect(cardIn(page, 'Em negociação', name)).toBeVisible();
  await expect(statusDialog(page)).toHaveCount(0);
  await expect.poll(async () => (await state(id)).status).toBe('negotiating');
});

test('ask: "Não mostrar novamente" with Só mover stores off and the next move does not change the status', async ({
  page,
}) => {
  const { id, name } = await seedMove(page, 'Off');

  await moveVia(page, name, 'Em conversa');
  await statusDialog(page).getByLabel('Não mostrar esta mensagem novamente').check();
  await statusDialog(page).getByRole('button', { name: 'Só mover a negociação' }).click();
  await expect(cardIn(page, 'Em conversa', name)).toBeVisible();
  await expect.poll(() => mode('stageLeadStatus')).toBe('off');

  await moveVia(page, name, 'Em negociação');
  await expect(cardIn(page, 'Em negociação', name)).toBeVisible();
  await expect(statusDialog(page)).toHaveCount(0);
  await expect
    .poll(async () => await state(id))
    .toMatchObject({ stage: 'negotiating', status: 'to_contact' });
});

test('ask: no status change does not open the dialog', async ({ page }) => {
  const name = `E2E Mover Sem mudança ${stamp()}`;
  const id = await seedLead(name, 'talking');

  await query("update leads set contact_status = 'replied' where id = $1", [id]);
  await setModes('ask', 'ask', 'ask');
  await openFunnel(page);
  await moveVia(page, name, 'Abordado');
  await expect(cardIn(page, 'Abordado', name)).toBeVisible();
  await expect(statusDialog(page)).toHaveCount(0);
  expect((await state(id)).status).toBe('replied');
});

test('auto applies and off does not change the status, without a dialog', async ({ page }) => {
  for (const [stage, status] of [
    ['auto', 'replied'],
    ['off', 'to_contact'],
  ] as const) {
    const { id, name } = await seedMove(page, stage, stage);

    await moveVia(page, name, 'Em conversa');
    await expect(cardIn(page, 'Em conversa', name)).toBeVisible();
    await expect(statusDialog(page)).toHaveCount(0);
    await expect.poll(async () => (await state(id)).status).toBe(status);
  }
});

test('ask: dragging with the mouse opens the dialog and "Desfazer" shows up after the response', async ({
  page,
}) => {
  // neighboring columns: a long drag triggers the board horizontal auto-scroll
  const name = `E2E Mover Arrastar ${stamp()}`;
  const id = await seedLead(name, 'to_contact');

  await setModes('ask', 'ask', 'ask');
  await openFunnel(page);
  await mouseDrag(
    page,
    cardIn(page, 'A abordar', name),
    page.getByRole('list', { name: 'Cartões de Abordado' }),
  );
  await expect(statusDialog(page)).toBeVisible();
  await expect(page.getByText('Desfazer')).toHaveCount(0); // the toast only comes after the response
  await statusDialog(page).getByRole('button', { name: 'Atualizar status do lead' }).click();
  await expect(cardIn(page, 'Abordado', name)).toBeVisible();
  await expect(page.getByText('Desfazer')).toBeVisible();
  await expect
    .poll(async () => await state(id))
    .toMatchObject({ stage: 'contacted', status: 'contacted' });
});

test('ask: Ganho goes on with the won dialog, not the status one', async ({ page }) => {
  const { id, name } = await seedMove(page, 'Ganho');

  await moveVia(page, name, 'Ganho');

  const win = page.getByRole('dialog', { name: 'Negociação ganha' });

  await expect(win).toBeVisible();
  await expect(statusDialog(page)).toHaveCount(0);
  await win.getByLabel('Valor final (R$)').fill('1.500,00');
  await win.getByRole('button', { name: 'Confirmar ganho' }).click();
  await expect(cardIn(page, 'Ganho', name)).toBeVisible();
  await expect.poll(async () => (await state(id)).status).toBe('client');
});

// #36: after moving through the menu, the focus goes back to the card even with the status dialog in between
// (one test per answer: two moves in a row step on each other with the first one's refresh)
for (const [title, answer] of [
  ['"Atualizar status do lead"', 'Atualizar status do lead'],
  ['"Só mover a negociação"', 'Só mover a negociação'],
  ['Esc', null],
] as const) {
  test(`ask: moving by keyboard and answering ${title} leaves the focus on the card`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'atalho de teclado do desktop');

    const name = `E2E Mover Foco ${stamp()}`;

    await seedLead(name, 'to_contact');
    await setModes('ask', 'ask', 'ask');
    await openFunnel(page);
    await page.getByRole('button', { name: `Mover ${name} para…` }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'Abordado', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(statusDialog(page)).toBeVisible();

    if (answer) await statusDialog(page).getByRole('button', { name: answer }).press('Enter');
    else await page.keyboard.press('Escape');

    await expect(statusDialog(page)).toHaveCount(0);
    await expect(
      page
        .getByRole('list', { name: 'Cartões de Abordado' })
        .getByRole('button', { name: `Mover ${name} para…` }),
    ).toBeFocused();
  });
}
