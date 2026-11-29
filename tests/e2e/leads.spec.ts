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
  // no celular, clicar no nome abre a rota cheia /leads/[id]; no desktop, o drawer
  const drawer = fullPage ? page.getByRole('main') : page.getByRole('dialog', { name });

  await drawer.getByRole('button', { name: 'Excluir' }).click();

  const confirm = page.getByRole('dialog', { name: 'Excluir lead' });

  await confirm.getByLabel(`Digite "${name}" para confirmar`).fill(name);
  await confirm.getByRole('button', { name: 'Excluir definitivamente' }).click();
  await expect(page.getByText('Lead excluído')).toBeVisible();
}

test('criar → editar → marcar Não contatar → excluir', async ({ page }) => {
  const name = `Clínica E2E ${stamp()}`;

  await login(page);

  const dialog = await createLead(page, name, phone());

  await dialog.getByRole('button', { name: 'Criar lead' }).click();
  await expect(page.getByText('Lead criado')).toBeVisible();
  await expect(page).toHaveURL(/lead=/);

  // score: site desconhecido (0) + nota 4,8 com 50 avaliações (20) = 20 + ticket do nicho
  const lead = page.getByRole('dialog', { name });

  await expect(lead.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(lead.getByText('Reputação', { exact: false }).first()).toBeVisible();

  // editar na aba Dados
  await lead.getByRole('tab', { name: 'Dados' }).click();
  await lead.getByLabel('Próxima ação').fill('Ligar na segunda');
  await lead.getByLabel('Situação do site').selectOption('Só rede social');
  await lead.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Lead salvo')).toBeVisible();
  await lead.getByRole('tab', { name: 'Resumo' }).click();
  await expect(lead.getByText('Ligar na segunda')).toBeVisible();
  await expect(lead.getByText('Site fraco ou ausente')).toBeVisible();

  // marcar Não contatar
  await lead.getByRole('button', { name: 'Não contatar' }).click();

  const dnc = page.getByRole('dialog', { name: 'Marcar como Não contatar' });

  await dnc.getByRole('textbox', { name: 'Motivo' }).fill('Pediu para parar (teste e2e)');
  await dnc.getByRole('button', { name: 'Marcar como Não contatar' }).click();
  await expect(page.getByText('Lead marcado como Não contatar')).toBeVisible();
  await expect(lead.getByRole('status').getByText('Pediu para parar (teste e2e)')).toBeVisible();
  await expect(lead.getByRole('button', { name: 'Não contatar' })).toHaveCount(0);

  await deleteOpenLead(page, name);
});

test('origem: escolher na criação, filtrar a lista e editar no detalhe', async ({
  page,
  isMobile,
}) => {
  const name = `Origem E2E ${stamp()}`;

  await login(page);

  const dialog = await createLead(page, name, phone());

  // a origem vem preselecionada em "Prospecção (manual)" e é obrigatória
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

  // filtro: só o lead novo, não os de base (Prospecção manual)
  await page.goto('/leads?origin=referral');
  await expect(page.getByTestId('lead-row').filter({ hasText: name })).toHaveCount(1);
  await expect(page.getByTestId('lead-row').filter({ hasText: 'Base ' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Filtros' }).click();
  await expect(page.getByLabel('Origem', { exact: true })).toHaveValue('referral');
  await expect(page.getByLabel('Origem', { exact: true }).getByRole('option')).toHaveCount(9); // Todas + 8

  // editar no detalhe, aba Dados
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
  dialog = await createLead(page, name, phone()); // mesmo nome + região, outro telefone
  await dialog.getByRole('button', { name: 'Criar lead' }).click();
  await expect(dialog.getByText('Já existe um lead parecido.')).toBeVisible();
  await expect(dialog.getByRole('list', { name: 'Leads parecidos' })).toContainText(name);
  await dialog.getByRole('button', { name: 'Abrir existente' }).click();
  await expect(page).toHaveURL(/lead=/);

  const lead = page.getByRole('dialog', { name });

  await expect(lead.getByRole('heading', { name, level: 1 })).toBeVisible();
  await deleteOpenLead(page, name);
});

test('tabela virtualizada, busca e edição inline persistem', async ({ page, isMobile }) => {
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

  // antes da hidratação a edição não dispara a Server Action: repete até o banco refletir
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

test('importação mostra a simulação sem gravar e a exportação traz os 40 cabeçalhos', async ({
  page,
}) => {
  await login(page, '/leads/importar');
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
