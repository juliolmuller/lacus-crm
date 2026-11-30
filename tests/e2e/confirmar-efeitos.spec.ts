import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

import { query, removeLeads, seedDeals } from './db';

// O modo `ask` é uma configuração global: serial e restaurada a cada teste.
test.describe.configure({ mode: 'serial' });
// a configuração é uma linha única do banco: desktop e mobile em paralelo se atropelariam
test.skip(({ isMobile }) => isMobile, 'configuração global: roda só no desktop');

const stamp = (): string => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const created: string[] = [];
const modes = (o: string, i: string): string =>
  JSON.stringify({ interactionOutbound: o, interactionInbound: i, stageLeadStatus: 'auto' });
const setModes = (o: string, i: string): Promise<unknown[]> =>
  query(
    `insert into settings (key, value) values ('status_automation', $1::jsonb)
     on conflict (key) do update set value = excluded.value`,
    [modes(o, i)],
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

const mode = async (key: 'interactionInbound' | 'interactionOutbound'): Promise<string> =>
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

test('inbound em ask lista as mudanças, foca "Aplicar" e aplica', async ({ page }) => {
  const id = await seedLead(`E2E Confirmar ${stamp()}`);

  await fill(page, id, { summary: 'Respondeu' });

  const d = confirmDialog(page);

  await expect(d.getByText('Mover a negociação de Abordado para Em conversa')).toBeVisible();
  await expect(d.getByText('Alterar o status do lead de A abordar para Respondeu')).toBeVisible();
  await expect(d.getByRole('button', { name: 'Aplicar mudanças' })).toBeFocused();

  const { violations } = await new AxeBuilder({ page }).include('dialog[open]').analyze();

  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);

  await d.getByRole('button', { name: 'Aplicar mudanças' }).click();
  await expect(page.getByText('Interação registrada').last()).toBeVisible();
  expect(await state(id)).toEqual({ interactions: '1', stage: 'talking', status: 'replied' });
});

test('"Só registrar" grava a interação sem mexer na etapa nem no status', async ({ page }) => {
  const id = await seedLead(`E2E Só registrar ${stamp()}`);

  await fill(page, id, { summary: 'Respondeu' });
  await confirmDialog(page).getByRole('button', { name: 'Só registrar a interação' }).click();
  await expect(page.getByText('Interação registrada').last()).toBeVisible();
  expect(await state(id)).toEqual({ interactions: '1', stage: 'contacted', status: 'to_contact' });
});

test('Esc cancela e não grava nada', async ({ page }) => {
  const id = await seedLead(`E2E Cancelar ${stamp()}`);

  await fill(page, id, { summary: 'Respondeu' });
  await expect(confirmDialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(confirmDialog(page)).toHaveCount(0);
  expect(await state(id)).toEqual({ interactions: '0', stage: 'contacted', status: 'to_contact' });
});

test('"Não mostrar novamente" com Aplicar grava auto e some o diálogo', async ({ page }) => {
  const [a, b] = [
    await seedLead(`E2E Lembrar A ${stamp()}`),
    await seedLead(`E2E Lembrar B ${stamp()}`),
  ];

  await fill(page, a, { summary: 'Respondeu A' });
  await confirmDialog(page).getByLabel('Não mostrar esta mensagem novamente').check();
  await confirmDialog(page).getByRole('button', { name: 'Aplicar mudanças' }).click();
  await expect(page.getByText('Interação registrada').last()).toBeVisible();
  expect(await mode('interactionInbound')).toBe('auto');
  expect(await mode('interactionOutbound')).toBe('ask');

  await fill(page, b, { summary: 'Respondeu B' });
  await expect(page.getByText('Interação registrada').last()).toBeVisible();
  await expect(confirmDialog(page)).toHaveCount(0);
  expect(await state(b)).toEqual({ interactions: '1', stage: 'talking', status: 'replied' });
});

test('"Não mostrar novamente" com Só registrar grava off e nada é aplicado depois', async ({
  page,
}) => {
  const [a, b] = [await seedLead(`E2E Off A ${stamp()}`), await seedLead(`E2E Off B ${stamp()}`)];

  await fill(page, a, { summary: 'Respondeu A' });
  await confirmDialog(page).getByLabel('Não mostrar esta mensagem novamente').check();
  await confirmDialog(page).getByRole('button', { name: 'Só registrar a interação' }).click();
  await expect(page.getByText('Interação registrada').last()).toBeVisible();
  expect(await mode('interactionInbound')).toBe('off');

  await fill(page, b, { summary: 'Respondeu B' });
  await expect(page.getByText('Interação registrada').last()).toBeVisible();
  await expect(confirmDialog(page)).toHaveCount(0);
  expect(await state(b)).toEqual({ interactions: '1', stage: 'contacted', status: 'to_contact' });
});

test('nota e inbound sem mudança a fazer não abrem o diálogo', async ({ page }) => {
  const id = await seedLead(`E2E Sem diálogo ${stamp()}`);

  await fill(page, id, { type: 'note', direction: 'internal', summary: 'Anotação' });
  await expect(page.getByText('Interação registrada').last()).toBeVisible();
  await expect(confirmDialog(page)).toHaveCount(0);

  const done = await seedLead(`E2E Já em conversa ${stamp()}`, 'talking');

  await query("update leads set contact_status = 'replied' where id = $1", [done]);
  await fill(page, done, { summary: 'Respondeu de novo' });
  await expect(page.getByText('Interação registrada').last()).toBeVisible();
  await expect(confirmDialog(page)).toHaveCount(0);
});

test('"Registrar como abordado?" passa pela confirmação', async ({ page }) => {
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

test('concluir lembrete com interação confirma; cancelar mantém o lembrete aberto', async ({
  page,
}) => {
  const tag = stamp();
  const id = await seedLead(`E2E Lembrete ${tag}`);

  await query(
    "insert into reminders (lead_id, title, due_at) values ($1, $2, now() - interval '1 hour')",
    [id, `Retorno ${tag}`],
  );
  await page.goto('/api/e2e/login?next=/lembretes?tab=overdue');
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
