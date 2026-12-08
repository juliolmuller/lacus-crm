import { expect, type Locator, type Page, test } from '@playwright/test';

import { query, removeLeads, seedDeals } from './db';

const stamp = (): string => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const created: string[] = [];

test.afterEach(async () => {
  await removeLeads(created.splice(0));
});

async function seedLead(
  name: string,
  stage: null | string = null,
): Promise<{ dealId?: string; id: string; name: string }> {
  const [row] = await seedDeals([name], stage);

  created.push(row!.id);

  return row!;
}

const addReminder = (
  leadId: string,
  title: string,
  dueSql: string,
): Promise<Array<Record<string, unknown>>> =>
  query(`insert into reminders (lead_id, title, due_at) values ($1, $2, ${dueSql}) returning id`, [
    leadId,
    title,
  ]);

const item = (page: Page, title: string): Locator =>
  page.getByTestId('reminder').filter({ hasText: title });

test('reminders: postponing goes to Próximos; completing goes to Concluídos', async ({ page }) => {
  const tag = stamp();
  const lead = await seedLead(`E2E Lembrete ${tag}`);

  await addReminder(lead.id, `Ligar ${tag}`, "now() - interval '2 hours'");
  await addReminder(lead.id, `Enviar ${tag}`, "now() - interval '1 hour'");

  await page.goto('/api/e2e/login?next=/reminders?tab=overdue');
  await expect(page.getByRole('heading', { name: 'Lembretes', level: 1 })).toBeVisible();
  await expect(item(page, `Ligar ${tag}`)).toContainText('Atrasado');

  // postpone: tomorrow, 9:30
  await item(page, `Ligar ${tag}`).getByRole('button', { name: 'Adiar' }).click();
  await page.getByRole('button', { name: 'Amanhã, 9h30' }).click();
  await expect(item(page, `Ligar ${tag}`)).toHaveCount(0);

  const [moved] = await query<{ due_at: Date; snooze_count: number; sync_status: string }>(
    'select due_at, snooze_count, sync_status from reminders where title = $1',
    [`Ligar ${tag}`],
  );

  expect(moved!.snooze_count).toBe(1);
  expect(moved!.sync_status).not.toBe('error');
  await page.getByRole('link', { name: 'Próximos' }).click();
  await expect(item(page, `Ligar ${tag}`)).toBeVisible();

  // complete, without an interaction
  await page.getByRole('link', { name: /Atrasados/ }).click();
  await item(page, `Enviar ${tag}`).getByRole('button', { name: 'Concluir' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Concluir', exact: true }).click();
  await expect(item(page, `Enviar ${tag}`)).toHaveCount(0);
  await page.getByRole('link', { name: 'Concluídos' }).click();
  await expect(item(page, `Enviar ${tag}`)).toBeVisible();

  const [done] = await query<{ status: string }>('select status from reminders where title = $1', [
    `Enviar ${tag}`,
  ]);

  expect(done!.status).toBe('done');
});

test('reminders: the Claude session shortcut only with a lead link', async ({ page }) => {
  const tag = stamp();
  const withSession = await seedLead(`E2E Com sessão ${tag}`);
  const without = await seedLead(`E2E Sem sessão ${tag}`);

  await query('update leads set session_url = $1 where id = $2', [
    'https://claude.ai/chat/e2e',
    withSession.id,
  ]);
  await addReminder(withSession.id, `Com ${tag}`, "now() - interval '2 hours'");
  await addReminder(without.id, `Sem ${tag}`, "now() - interval '2 hours'");

  await page.goto('/api/e2e/login?next=/reminders?tab=overdue');

  const link = (title: string, name: string): Locator =>
    item(page, title).getByRole('link', { name: `Sessão do Claude de ${name}` });

  await expect(link(`Com ${tag}`, withSession.name)).toHaveAttribute(
    'href',
    'https://claude.ai/chat/e2e',
  );
  await expect(item(page, `Sem ${tag}`)).toBeVisible();
  await expect(link(`Sem ${tag}`, without.name)).toHaveCount(0);
});

test('completing while recording an interaction', async ({ page }) => {
  const tag = stamp();
  const lead = await seedLead(`E2E Concluir ${tag}`);

  await addReminder(lead.id, `Retorno ${tag}`, "now() - interval '1 hour'");
  await page.goto('/api/e2e/login?next=/reminders?tab=overdue');
  await item(page, `Retorno ${tag}`).getByRole('button', { name: 'Concluir' }).click();

  const dialog = page.getByRole('dialog');

  await dialog.getByLabel('Registrar uma interação junto').check();
  // a note changes neither stage nor status: the test does not depend on the automation mode (confirm-effects.spec.ts covers the dialog)
  await dialog.getByLabel('Tipo').selectOption('note');
  await dialog.getByLabel('Resumo').fill(`Falei por telefone ${tag}`);
  await dialog.getByRole('button', { name: 'Concluir', exact: true }).click();
  await expect(item(page, `Retorno ${tag}`)).toHaveCount(0);

  const rows = await query<{ n: string }>(
    "select count(*)::text as n from interactions where lead_id = $1 and summary like 'Falei por telefone%'",
    [lead.id],
  );

  expect(rows[0]!.n).toBe('1');
});

test('a Proposta interaction on the lead creates 3 reminders and the tab shows the date shortcuts', async ({
  page,
}) => {
  const tag = stamp();
  const lead = await seedLead(`E2E Proposta ${tag}`, 'negotiating');

  await page.goto(`/api/e2e/login?next=/leads/${lead.id}`);
  await page.getByRole('tab', { name: /Interações/ }).click();
  await page.getByLabel('Tipo').selectOption('proposal');
  await page.getByRole('textbox', { name: 'Resumo', exact: true }).fill(`Proposta enviada ${tag}`);
  await page.getByRole('button', { name: 'Registrar interação' }).click();
  await expect(page.getByText(/3 lembretes criados/)).toBeVisible();
  await page.getByRole('tab', { name: 'Lembretes' }).click();
  for (const n of [1, 2, 3]) await expect(item(page, `Follow-up da proposta ${n}`)).toBeVisible();
  const rows = await query<{ n: string }>(
    "select count(*)::text as n from reminders where lead_id = $1 and source = 'rule'",
    [lead.id],
  );

  expect(rows[0]!.n).toBe('3');

  // manual reminder by shortcut
  await page.getByLabel('Novo lembrete').fill(`Ligar ${tag}`);
  await page.getByRole('button', { name: 'Amanhã, 9h30' }).click();
  await expect(item(page, `Ligar ${tag}`)).toBeVisible();

  // an inbound cancels the rules' pending ones
  await page.getByRole('tab', { name: /Interações/ }).click();
  await page.getByLabel('Direção').selectOption('inbound');
  await page.getByRole('textbox', { name: 'Resumo', exact: true }).fill(`Respondeu ${tag}`);
  await page.getByRole('button', { name: 'Registrar interação' }).click();
  await expect(page.getByText('Interação registrada').last()).toBeVisible();
  await expect
    .poll(
      async () =>
        (
          await query<{ n: string }>(
            "select count(*)::text as n from reminders where lead_id = $1 and source = 'rule' and status = 'open'",
            [lead.id],
          )
        )[0]!.n,
    )
    .toBe('0');
});

test('the funnel card shows the next follow-up, in red if overdue', async ({ page }) => {
  const tag = stamp();
  const lead = await seedLead(`E2E Cartão ${tag}`, 'to_contact');

  await addReminder(lead.id, `Atrasado ${tag}`, "now() - interval '3 hours'");
  await page.goto('/api/e2e/login?next=/funnel');

  const card = page.getByRole('button', { name: new RegExp(`^E2E Cartão ${tag}`) });

  if ((await card.count()) === 0)
    await page
      .getByRole('navigation', { name: 'Etapas' })
      .getByRole('button', { name: /A abordar/ })
      .click();

  await expect(card.getByText(/Follow-up: \d{2}\/\d{2}/)).toBeVisible();
  await expect(card.getByText(/Follow-up: \d{2}\/\d{2}/)).toHaveClass(/text-danger-text/);
});

test.describe('somente desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'estado global (uma conexão Google; um job por vez)');

  test('invalid_grant: the banner asks to reconnect and goes away on connecting', async ({
    page,
  }) => {
    const [existing] = await query('select id from google_connections limit 1');

    test.skip(!!existing, 'já existe uma conexão Google real neste banco');

    const [row] = await query<{ id: number }>(
      `insert into google_connections (google_email, refresh_token_enc, status, last_error)
       values ('e2e@example.com', 'v1.x.x.x', 'needs_reauth', 'invalid_grant') returning id`,
    );

    try {
      await page.goto('/api/e2e/login?next=/reminders');

      const banner = page.getByTestId('google-banner');

      await expect(banner).toContainText('precisa ser reconectado');
      await expect(banner.getByRole('link', { name: 'Reconectar' })).toHaveAttribute(
        'href',
        '/api/google/connect',
      );
    } finally {
      await query('delete from google_connections where id = $1', [row!.id]);
    }
  });

  test('follow-ups job: requires CRON_SECRET and is idempotent by ce-id', async ({ request }) => {
    const url = '/api/jobs/followups';

    expect((await request.post(url)).status()).toBe(401);
    expect(
      (await request.post(url, { headers: { authorization: 'Bearer errado' } })).status(),
    ).toBe(401);

    const headers = {
      'authorization': `Bearer ${process.env.CRON_SECRET}`,
      'ce-id': `e2e-${stamp()}`,
    };
    const first = await request.post(url, { headers });

    expect(first.status()).toBe(200);
    expect((await first.json()).duplicate).toBe(false);

    const second = await request.post(url, { headers });

    expect(await second.json()).toEqual({ duplicate: true });
  });
});

const withContact = (
  leadId: string,
  email: null | string = 'contato@clinica.example',
): Promise<unknown> =>
  query(
    "update leads set phone_e164 = '+5541999990000', phone = '(41) 99999-0000', email = $2 where id = $1",
    [leadId, email],
  );

test('a reminder with a ready-to-send message: create, edit to e-mail, clear', async ({ page }) => {
  const tag = stamp();
  const lead = await seedLead(`E2E Mensagem ${tag}`);

  await withContact(lead.id);
  await page.goto(`/api/e2e/login?next=/leads/${lead.id}`);
  await page.getByRole('tab', { name: 'Lembretes' }).click();

  // create with a WhatsApp message
  await page.getByLabel('Novo lembrete').fill(`Mensagem ${tag}`);
  await page.getByRole('button', { name: 'Adicionar mensagem pronta' }).click();

  const fields = page.locator('#new-reminder-message');

  await fields.getByLabel('Canal').selectOption('whatsapp');
  await fields.getByLabel('Texto da mensagem').fill('Olá, tudo bem? & mais #1');
  await page.getByRole('button', { name: 'Amanhã, 9h30' }).click();
  await expect(item(page, `Mensagem ${tag}`)).toBeVisible();

  const send = item(page, `Mensagem ${tag}`).getByRole('link', { name: 'Enviar por WhatsApp' });

  await expect(send).toHaveAttribute('href', /^https:\/\/wa\.me\/5541999990000\?text=/);
  expect(decodeURIComponent((await send.getAttribute('href'))!.split('?text=')[1]!)).toBe(
    'Olá, tudo bem? & mais #1',
  );
  await expect(send).toHaveAttribute('target', '_blank');
  await expect(send).toHaveText('WhatsApp');
  // the old bottom-row control is gone
  await expect(
    item(page, `Mensagem ${tag}`).getByText('Enviar por WhatsApp', { exact: true }),
  ).toHaveCount(0);

  const toggle = item(page, `Mensagem ${tag}`).getByRole('button', { name: 'Mensagem pronta' });
  const body = item(page, `Mensagem ${tag}`).getByText('Olá, tudo bem? & mais #1');

  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(body).toBeVisible();
  await toggle.click();
  await expect(body).toBeHidden();

  // links never log anything
  const [none] = await query<{ n: string }>(
    'select count(*)::text as n from interactions where lead_id = $1',
    [lead.id],
  );

  expect(none!.n).toBe('0');

  // edit to e-mail with subject and BCC
  await item(page, `Mensagem ${tag}`).getByRole('button', { name: 'Editar' }).click();

  const dialog = page.getByRole('dialog', { name: 'Editar lembrete' });

  await dialog.getByLabel('Canal').selectOption('email');
  await dialog.getByLabel('Assunto').fill('Proposta de site');
  await dialog.getByLabel('Cco').fill('Um@Exemplo.com; dois@exemplo.com');
  await dialog.getByRole('button', { name: 'Salvar' }).click();

  const mail = item(page, `Mensagem ${tag}`).getByRole('link', { name: 'Enviar por e-mail' });

  await expect(mail).toHaveAttribute(
    'href',
    'mailto:contato%40clinica.example?subject=Proposta%20de%20site&bcc=um%40exemplo.com,dois%40exemplo.com&body=Ol%C3%A1%2C%20tudo%20bem%3F%20%26%20mais%20%231',
  );
  await expect(mail).toHaveText('E-mail');
  await expect(
    item(page, `Mensagem ${tag}`).getByRole('link', { name: 'Enviar por WhatsApp' }),
  ).toHaveCount(0);

  const [row] = await query<{ message_bcc: string; message_channel: string }>(
    'select message_channel, message_bcc from reminders where title = $1',
    [`Mensagem ${tag}`],
  );

  expect(row).toEqual({ message_channel: 'email', message_bcc: 'um@exemplo.com,dois@exemplo.com' });

  // clear it: back to a plain reminder
  await item(page, `Mensagem ${tag}`).getByRole('button', { name: 'Editar' }).click();
  await dialog.getByLabel('Canal').selectOption('');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(item(page, `Mensagem ${tag}`).getByRole('link', { name: /Enviar por/ })).toHaveCount(
    0,
  );
  await expect(item(page, `Mensagem ${tag}`).getByText(/Mensagem pronta/)).toHaveCount(0);

  const [cleared] = await query<{ message_body: null | string; message_channel: null | string }>(
    'select message_channel, message_body from reminders where title = $1',
    [`Mensagem ${tag}`],
  );

  expect(cleared).toEqual({ message_channel: null, message_body: null });
});

test('a message needs a text and the reminder card says what the lead lacks', async ({ page }) => {
  const tag = stamp();
  const lead = await seedLead(`E2E Sem contato ${tag}`);

  await addReminder(lead.id, `Zap ${tag}`, "now() - interval '2 hours'");
  await addReminder(lead.id, `Mail ${tag}`, "now() - interval '1 hour'");
  await addReminder(lead.id, `Outro ${tag}`, "now() - interval '30 minutes'");
  await query(
    "update reminders set message_channel = 'whatsapp', message_body = 'Oi' where title = $1",
    [`Zap ${tag}`],
  );
  await query(
    "update reminders set message_channel = 'other', message_body = 'Ligar' where title = $1",
    [`Outro ${tag}`],
  );
  await query(
    "update reminders set message_channel = 'email', message_body = 'Oi', message_subject = 'S' where title = $1",
    [`Mail ${tag}`],
  );
  await page.goto('/api/e2e/login?next=/reminders?tab=overdue');
  await expect(
    item(page, `Zap ${tag}`).getByText('Sem telefone no lead para abrir o WhatsApp.'),
  ).toBeVisible();
  await expect(item(page, `Zap ${tag}`).getByRole('link', { name: /Enviar por/ })).toHaveCount(0);
  await expect(
    item(page, `Mail ${tag}`).getByText('Sem e-mail no lead para abrir o e-mail.'),
  ).toBeVisible();
  await expect(item(page, `Mail ${tag}`).getByRole('link', { name: /Enviar por/ })).toHaveCount(0);
  // copying stays available and the channel is plain text
  await expect(
    item(page, `Mail ${tag}`).getByRole('button', { name: 'Copiar mensagem' }),
  ).toBeVisible();
  await expect(
    item(page, `Zap ${tag}`).getByRole('button', { name: 'Copiar mensagem' }),
  ).toBeVisible();
  await expect(item(page, `Zap ${tag}`).getByText('WhatsApp', { exact: true })).toBeVisible();
  // `other` has nothing to open: plain channel text, no link and no hint, but still copyable
  await expect(item(page, `Outro ${tag}`).getByText('Outro', { exact: true })).toBeVisible();
  await expect(item(page, `Outro ${tag}`).getByRole('link', { name: /Enviar por/ })).toHaveCount(0);
  await expect(
    item(page, `Outro ${tag}`).getByRole('button', { name: 'Copiar mensagem' }),
  ).toBeVisible();
  await expect(item(page, `Outro ${tag}`).getByText(/Sem (telefone|e-mail) no lead/)).toHaveCount(
    0,
  );

  // with the phone the missing hint goes away and the link replaces the plain WhatsApp shortcut
  await withContact(lead.id);
  await page.reload();
  await expect(
    item(page, `Zap ${tag}`).getByRole('link', { name: 'Enviar por WhatsApp' }),
  ).toHaveAttribute('href', 'https://wa.me/5541999990000?text=Oi');
  await expect(
    item(page, `Zap ${tag}`).getByRole('link', { name: 'WhatsApp', exact: true }),
  ).toHaveCount(0);
});

test('the message actions sit on the message line, above the action row', async ({ page }) => {
  const tag = stamp();
  const lead = await seedLead(`E2E Linha ${tag}`);

  await withContact(lead.id);
  await addReminder(lead.id, `Linha ${tag}`, "now() - interval '1 hour'");
  await query(
    "update reminders set message_channel = 'whatsapp', message_body = 'Oi' where title = $1",
    [`Linha ${tag}`],
  );
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/api/e2e/login?next=/reminders?tab=overdue');

  const card = item(page, `Linha ${tag}`);
  const toggle = await card.getByRole('button', { name: 'Mensagem pronta' }).boundingBox();
  const copy = await card.getByRole('button', { name: 'Copiar mensagem' }).boundingBox();
  const send = await card.getByRole('link', { name: 'Enviar por WhatsApp' }).boundingBox();
  const done = await card.getByRole('button', { name: 'Concluir' }).boundingBox();
  const mid = (b: NonNullable<typeof toggle>): number => b.y + b.height / 2;

  expect(Math.abs(mid(copy!) - mid(toggle!))).toBeLessThan(6);
  expect(Math.abs(mid(send!) - mid(toggle!))).toBeLessThan(6);
  expect(copy!.y + copy!.height).toBeLessThanOrEqual(done!.y);

  // a finished reminder gets neither the link nor the copy button
  await query("update reminders set status = 'done', completed_at = now() where title = $1", [
    `Linha ${tag}`,
  ]);
  await page.goto('/reminders?tab=done');
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: 'Copiar mensagem' })).toHaveCount(0);
  await expect(card.getByRole('link', { name: /Enviar por/ })).toHaveCount(0);
});

test('the funnel card links to the ready-to-send message of the next reminder', async ({
  page,
}) => {
  const tag = stamp();
  const lead = await seedLead(`E2E Funil Msg ${tag}`, 'to_contact');

  await withContact(lead.id);
  await addReminder(lead.id, `Msg ${tag}`, "now() + interval '1 day'");
  await query(
    "update reminders set message_channel = 'whatsapp', message_body = 'Olá' where title = $1",
    [`Msg ${tag}`],
  );
  await page.goto('/api/e2e/login?next=/funnel');

  const stage = page
    .getByRole('navigation', { name: 'Etapas' })
    .getByRole('button', { name: /A abordar/ });

  if (await stage.count()) await stage.click();

  const link = page.getByRole('link', {
    name: `Enviar mensagem pronta por WhatsApp a ${lead.name}`,
  });

  await expect(link).toHaveAttribute('href', 'https://wa.me/5541999990000?text=Ol%C3%A1');
});
