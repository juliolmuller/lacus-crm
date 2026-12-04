import { expect, type Locator, type Page, test } from '@playwright/test';

import { query } from './db';

const stamp = (): string => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const phone = (): string => `(41) 9${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

async function login(page: Page, next = '/leads'): Promise<void> {
  await page.goto(`/api/e2e/login?next=${next}`);
  await expect(page).toHaveURL(new RegExp(next.replace('/', '\\/')));
}

async function createLead(page: Page, name: string, tel: string): Promise<Locator> {
  await page.getByRole('button', { name: 'Novo lead' }).click();

  const dialog = page.getByRole('dialog', { name: 'Novo lead' });

  await dialog.getByLabel('Nome do negócio').fill(name);
  await dialog.getByLabel('Nicho').selectOption({ index: 1 });
  await dialog.getByLabel('Cidade / bairro').fill('Xaxim, Curitiba/PR');
  await dialog.getByLabel('Telefone').fill(tel);
  await dialog.getByLabel('Nota no Maps').fill('4,8');
  await dialog.getByLabel('Avaliações no Maps').fill('50');

  return dialog;
}

async function deleteOpenLead(page: Page, name: string, fullPage = false): Promise<void> {
  // on mobile, clicking the name opens the full /leads/[id] route; on desktop, the drawer
  const drawer = fullPage ? page.getByRole('main') : page.getByRole('dialog', { name });

  await drawer.getByRole('button', { name: 'Excluir' }).click();

  const confirm = page.getByRole('dialog', { name: 'Excluir lead' });

  await confirm.getByLabel(`Digite "${name}" para confirmar`).fill(name);
  await confirm.getByRole('button', { name: 'Excluir definitivamente' }).click();
  await expect(page.getByText('Lead excluído')).toBeVisible();
}

test('create → edit → mark Não contatar → delete', async ({ page }) => {
  const name = `Clínica E2E ${stamp()}`;

  await login(page);

  const dialog = await createLead(page, name, phone());

  await dialog.getByRole('button', { name: 'Criar lead' }).click();
  await expect(page.getByText('Lead criado')).toBeVisible();
  await expect(page).toHaveURL(/lead=/);

  // score: unknown site (0) + rating 4.8 with 50 reviews (20) = 20 + the niche ticket
  const lead = page.getByRole('dialog', { name });

  await expect(lead.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(lead.getByText('Reputação', { exact: false }).first()).toBeVisible();

  // edit in the Dados tab
  await lead.getByRole('tab', { name: 'Dados' }).click();
  await lead.getByLabel('Próxima ação').fill('Ligar na segunda');
  await lead.getByLabel('Situação do site').selectOption('Só rede social');
  await lead.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Lead salvo')).toBeVisible();
  await lead.getByRole('tab', { name: 'Resumo' }).click();
  await expect(lead.getByText('Ligar na segunda')).toBeVisible();
  await expect(lead.getByText('Site fraco ou ausente')).toBeVisible();

  // mark Não contatar
  await lead.getByRole('button', { name: 'Não contatar' }).click();

  const dnc = page.getByRole('dialog', { name: 'Marcar como Não contatar' });

  await dnc.getByRole('textbox', { name: 'Motivo' }).fill('Pediu para parar (teste e2e)');
  await dnc.getByRole('button', { name: 'Marcar como Não contatar' }).click();
  await expect(page.getByText('Lead marcado como Não contatar')).toBeVisible();
  await expect(lead.getByRole('status').getByText('Pediu para parar (teste e2e)')).toBeVisible();
  await expect(lead.getByRole('button', { name: 'Não contatar' })).toHaveCount(0);

  await deleteOpenLead(page, name);
});

test('origin: choose on creation, filter the list and edit in the detail', async ({
  page,
  isMobile,
}) => {
  const name = `Origem E2E ${stamp()}`;

  await login(page);

  const dialog = await createLead(page, name, phone());

  // the origin comes preselected as "Prospecção (manual)" and is required
  await expect(dialog.getByLabel('Origem', { exact: true })).toHaveValue('Prospecção (manual)');
  await dialog.getByLabel('Origem', { exact: true }).selectOption('Indicação de outros clientes');
  await dialog.getByRole('button', { name: 'Criar lead' }).click();
  await expect(page.getByText('Lead criado')).toBeVisible();
  await expect(page).toHaveURL(/lead=/);

  const lead = page.getByRole('dialog', { name });

  await expect(
    lead
      .getByRole('tabpanel', { name: 'Resumo' })
      .locator('dd')
      .filter({ hasText: /^Indicação de outros clientes$/ }),
  ).toBeVisible();

  // filter: only the new lead, not the baseline ones (Prospecção manual)
  await page.goto('/leads?origin=referral');
  await expect(page.getByTestId('lead-row').filter({ hasText: name })).toHaveCount(1);
  await expect(page.getByTestId('lead-row').filter({ hasText: 'Base ' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Filtros' }).click();
  await expect(page.getByLabel('Origem', { exact: true })).toHaveValue('referral');
  await expect(page.getByLabel('Origem', { exact: true }).getByRole('option')).toHaveCount(9); // Todas + 8

  // edit in the detail, Dados tab
  await page
    .getByTestId('lead-row')
    .filter({ hasText: name })
    .getByRole('button', { name })
    .click();

  const detail = isMobile ? page.getByRole('main') : page.getByRole('dialog', { name });

  await detail.getByRole('tab', { name: 'Dados' }).click();
  await detail.getByLabel('Origem', { exact: true }).selectOption('Instagram');
  await detail.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Lead salvo')).toBeVisible();
  await detail.getByRole('tab', { name: 'Resumo' }).click();
  await expect(
    detail
      .getByRole('tabpanel', { name: 'Resumo' })
      .locator('dd')
      .filter({ hasText: /^Instagram$/ }),
  ).toBeVisible();
  await expect
    .poll(async () => (await query('select origin from leads where name = $1', [name]))[0]?.origin)
    .toBe('instagram');

  await deleteOpenLead(page, name, isMobile);
});

test('detecta duplicata e oferece abrir o existente', async ({ page }) => {
  const name = `Duplicada E2E ${stamp()}`;

  await login(page);

  let dialog = await createLead(page, name, phone());

  await dialog.getByRole('button', { name: 'Criar lead' }).click();
  await expect(page.getByText('Lead criado')).toBeVisible();

  await page.goto('/leads');
  dialog = await createLead(page, name, phone()); // same name + region, another phone
  await dialog.getByRole('button', { name: 'Criar lead' }).click();
  await expect(dialog.getByText('Já existe um lead parecido.')).toBeVisible();
  await expect(dialog.getByRole('list', { name: 'Leads parecidos' })).toContainText(name);
  await dialog.getByRole('button', { name: 'Abrir existente' }).click();
  await expect(page).toHaveURL(/lead=/);

  const lead = page.getByRole('dialog', { name });

  await expect(lead.getByRole('heading', { name, level: 1 })).toBeVisible();
  await deleteOpenLead(page, name);
});

test('virtualized table, search and inline edit persist', async ({ page, isMobile }) => {
  const name = `Inline E2E ${stamp()}`;

  await login(page);

  const dialog = await createLead(page, name, phone());

  await dialog.getByRole('button', { name: 'Criar lead' }).click();
  await expect(page.getByText('Lead criado')).toBeVisible();
  await page.goto('/leads');

  await page.getByRole('searchbox', { name: 'Buscar leads' }).fill(name);
  await expect(page).toHaveURL(/q=/);

  const row = page.getByTestId('lead-row').filter({ hasText: name });

  await expect(row).toHaveCount(1);

  // before hydration the edit does not fire the Server Action: repeats until the database reflects it
  const saves = (edit: () => Promise<unknown>, col: string, want: unknown): Promise<void> =>
    expect(async () => {
      await edit();
      await expect
        .poll(
          async () => (await query(`select ${col} as v from leads where name = $1`, [name]))[0]?.v,
          {
            timeout: 3000,
          },
        )
        .toBe(want);
    }).toPass();

  await saves(
    () => row.getByLabel(`Status de ${name}`).selectOption('Abordado'),
    'contact_status',
    'contacted',
  );
  await saves(
    async () => {
      await row.getByLabel(`Prioridade de ${name}`).fill('7');
      await row.getByLabel(`Prioridade de ${name}`).blur();
    },
    'priority',
    7,
  );

  await page.reload();

  const again = page.getByTestId('lead-row').filter({ hasText: name });

  await expect(again.getByLabel(`Status de ${name}`)).toHaveValue('contacted');
  await expect(again.getByLabel(`Prioridade de ${name}`)).toHaveValue('7');
  await again.getByRole('button', { name }).click();
  await deleteOpenLead(page, name, isMobile);
});

test('import shows the simulation without writing and the export carries the 40 headers', async ({
  page,
}) => {
  await login(page, '/leads/import');
  await page.getByLabel('Arquivo CSV').setInputFiles('tests/fixtures/leads-e2e.csv');
  await page.getByRole('button', { name: 'Simular importação' }).click();
  await expect(page.getByText('Criar: 2')).toBeVisible();
  await expect(page.getByText('Erros: 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Baixar relatório' })).toBeVisible();

  const res = await page.request.get('/api/leads/export?sep=,');

  expect(res.status()).toBe(200);

  const csv = await res.text();

  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv.split('\r\n')[0]!.split('","')).toHaveLength(40);
});
