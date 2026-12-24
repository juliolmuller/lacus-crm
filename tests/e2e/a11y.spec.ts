import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';

import { query, removeLeads, seedDeals } from './db';
import { type E2eLocale, setLocale } from './locale';

// SPEC 14: axe on the main routes, in both themes and both languages. Only serious/critical fail.
async function scan(page: Page, include?: string): Promise<void> {
  const axe = new AxeBuilder({ page });
  const { violations } = await (include ? axe.include(include) : axe).analyze();
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');

  expect(
    bad.map(
      (v) =>
        `${v.id}: ${v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(' '))
          .join(' | ')}`,
    ),
  ).toEqual([]);
}

async function open(
  page: Page,
  theme: 'dark' | 'light',
  path: string,
  heading: string,
): Promise<void> {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
  await page.goto(`/api/e2e/login?next=${path}`);
  await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  // the theme switch animates the colors; axe cannot measure in the middle of the transition
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important}' });
}

type Names = Record<E2eLocale, string>;
const same = (name: string): Names => ({ 'pt-BR': name, 'en': name });
const cards = { 'pt-BR': /^Cartões de/, 'en': /^Cards in/ };

const routes: Array<[string, Names, (p: Page, locale: E2eLocale) => Locator]> = [
  ['/', { 'pt-BR': 'Resumo', 'en': 'Overview' }, (p): Locator => p.getByTestId('kpis')],
  ['/leads', same('Leads'), (p): Locator => p.getByRole('table')],
  [
    '/funnel',
    { 'pt-BR': 'Funil', 'en': 'Pipeline' },
    (p, l): Locator => p.getByRole('list', { name: cards[l] }).first(),
  ],
  [
    '/calendar',
    { 'pt-BR': 'Calendário', 'en': 'Calendar' },
    (p, l): Locator =>
      p.getByRole('navigation', { name: l === 'en' ? 'Reminder filter' : 'Filtro de lembretes' }),
  ],
  [
    '/automation',
    { 'pt-BR': 'Automação', 'en': 'Automation' },
    (p): Locator => p.getByRole('table'),
  ],
  [
    '/settings',
    { 'pt-BR': 'Configurações', 'en': 'Settings' },
    (p, l): Locator =>
      p.getByRole('heading', { name: l === 'en' ? 'Profile' : 'Perfil', level: 2 }),
  ],
  ['/design-system', same('Design System'), (p): Locator => p.getByRole('heading', { level: 1 })],
];
const locales = ['pt-BR', 'en'] as const;
// the pt-BR titles keep the names they always had
const suffix = (locale: E2eLocale): string => (locale === 'en' ? ' in English' : '');

for (const [route, heading, ready] of routes) {
  for (const locale of locales) {
    for (const theme of ['light', 'dark'] as const) {
      test(`axe: ${route} in the ${theme} theme${suffix(locale)}`, async ({
        page,
        context,
        baseURL,
      }) => {
        await setLocale(context, baseURL, locale);
        await open(page, theme, route, heading[locale]);
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await ready(page, locale)
          .or(page.getByRole('list', { name: cards[locale] }).first())
          .first()
          .waitFor();
        await scan(page);
      });
    }
  }
}

// public routes (no session)
const publicRoutes: Array<[string, Names]> = [
  ['/login', { 'pt-BR': 'Entrar', 'en': 'Sign in' }],
  ['/~offline', { 'pt-BR': 'Você está offline', 'en': 'You are offline' }],
  ['/about', same('Lacus CRM')],
  ['/privacy', { 'pt-BR': 'Política de Privacidade', 'en': 'Privacy Policy' }],
  ['/terms', { 'pt-BR': 'Termos de Uso', 'en': 'Terms of Use' }],
];

for (const [route, heading] of publicRoutes) {
  for (const locale of locales) {
    for (const theme of ['light', 'dark'] as const) {
      test(`axe: ${route} in the ${theme} theme${suffix(locale)}`, async ({
        page,
        context,
        baseURL,
      }) => {
        await setLocale(context, baseURL, locale);
        await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
        await page.goto(route);
        await expect(
          page.getByRole('heading', { name: heading[locale], level: 1 }).first(),
        ).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important}' });
        await scan(page);
      });
    }
  }
}

// lead drawer with status badges, reminders and interactions (the phase 3 contrast debt)
for (const theme of ['light', 'dark'] as const) {
  test(`axe: lead with reminders and badges in the ${theme} theme`, async ({ page }) => {
    const [lead] = await seedDeals(
      [`E2E Axe ${Date.now()}${Math.floor(Math.random() * 1000)}`],
      'negotiating',
    );

    try {
      await query("update leads set contact_status = 'negotiating' where id = $1", [lead!.id]);
      await query(
        "insert into reminders (lead_id, title, due_at) values ($1, 'Atrasado', now() - interval '1 day')",
        [lead!.id],
      );
      await open(page, theme, `/leads/${lead!.id}`, lead!.name);
      await scan(page);
      await page.getByRole('tab', { name: 'Lembretes' }).click();
      await expect(page.getByTestId('reminder')).toBeVisible();
      await scan(page);
      await page.getByRole('tab', { name: /Interações/ }).click();
      await scan(page);
      await page.getByRole('tab', { name: 'Dados' }).click();
      await expect(page.getByLabel('Origem', { exact: true })).toBeVisible(); // editable origin select
      await scan(page);
    } finally {
      await removeLeads([lead!.id]);
    }
  });

  test(`axe: backdated history entries with the tooltip open in the ${theme} theme`, async ({
    page,
  }) => {
    const tag = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const [lead] = await seedDeals([`E2E Axe Retro ${tag}`], 'negotiating');

    try {
      await query(
        `insert into interactions (lead_id, deal_id, type, direction, summary, occurred_at, recorded_at, created_by)
         values ($1, $2, 'call', 'outbound', 'Ligação antiga', now() - interval '10 days', now(), 'mcp')`,
        [lead!.id, lead!.dealId],
      );
      await query(
        `insert into reminders (lead_id, title, due_at, status, completed_at, recorded_at)
         values ($1, $2, now() - interval '5 days', 'done', now() - interval '4 days', now())`,
        [lead!.id, `Concluído antigo ${tag}`],
      );
      await open(page, theme, `/leads/${lead!.id}`, lead!.name);
      await page.getByRole('tab', { name: /Interações/ }).click();

      const badge = page.getByRole('button', { name: 'Data retroativa' });

      await badge.click();
      await expect(page.getByRole('tooltip')).toBeVisible();
      await scan(page);
      await open(page, theme, '/calendar?tab=done', 'Calendário');

      const done = page.getByTestId('reminder').filter({ hasText: `Concluído antigo ${tag}` });

      await done.getByRole('button', { name: 'Data retroativa' }).click();
      await expect(done.getByRole('tooltip')).toBeVisible();
      await scan(page);
    } finally {
      await removeLeads([lead!.id]);
    }
  });

  test(`axe: reminders with ready-to-send messages in the ${theme} theme`, async ({ page }) => {
    const [lead] = await seedDeals(
      [`E2E Axe Mensagem ${Date.now()}${Math.floor(Math.random() * 1000)}`],
      'to_contact',
    );

    try {
      await query(
        "update leads set phone_e164 = '+5541999990000', email = 'axe@clinica.example' where id = $1",
        [lead!.id],
      );
      await query(
        `insert into reminders (lead_id, title, due_at, message_channel, message_body, message_subject, message_bcc) values
         ($1, 'Zap', now() - interval '3 hours', 'whatsapp', 'Olá, tudo bem?', null, null),
         ($1, 'Mail', now() - interval '2 hours', 'email', 'Corpo do e-mail', 'Assunto', 'a@x.com'),
         ($1, 'Outro', now() - interval '1 hour', 'other', 'Ligar e falar do site', null, null)`,
        [lead!.id],
      );
      await open(page, theme, `/leads/${lead!.id}`, lead!.name);
      await page.getByRole('tab', { name: 'Lembretes' }).click();
      await expect(page.getByTestId('reminder')).toHaveCount(3);
      await page
        .getByTestId('reminder')
        .filter({ hasText: 'Mail' })
        .getByRole('button', { name: 'Mensagem pronta' })
        .click();
      await page.getByRole('button', { name: 'Adicionar mensagem pronta' }).click();
      await page.locator('#new-reminder-message').getByLabel('Canal').selectOption('email');
      await scan(page);
      await page
        .getByTestId('reminder')
        .filter({ hasText: 'Mail' })
        .getByRole('button', { name: 'Editar' })
        .click();
      await scan(page);
      await page.keyboard.press('Escape');
      await open(page, theme, '/calendar?tab=overdue', 'Calendário');
      await expect(page.getByTestId('reminder').first()).toBeVisible();
      await scan(page);
    } finally {
      await removeLeads([lead!.id]);
    }
  });

  test(`axe: funil with postponed deals shown in the ${theme} theme`, async ({ page }) => {
    const [lead] = await seedDeals(
      [`E2E Axe Adiada ${Date.now()}${Math.floor(Math.random() * 1000)}`],
      'to_diagnose',
    );

    try {
      await query(
        "update deals set snoozed_until = (now() at time zone 'America/Sao_Paulo')::date + 30, snoozed_at = now() where id = $1",
        [lead!.dealId],
      );
      await open(page, theme, '/funnel?snoozed=true', 'Funil');
      await expect(page.getByText('Adiada até').first()).toBeVisible();
      await scan(page);
    } finally {
      await removeLeads([lead!.id]);
    }
  });

  test(`axe: home with a resume item in the ${theme} theme`, async ({ page }) => {
    const [lead] = await seedDeals(
      [`E2E Axe Retomada ${Date.now()}${Math.floor(Math.random() * 1000)}`],
      'to_diagnose',
    );

    try {
      await query(
        "update deals set snoozed_until = (now() at time zone 'America/Sao_Paulo')::date + 2, snoozed_at = now() where id = $1",
        [lead!.dealId],
      );
      await open(page, theme, '/?period=all', 'Resumo');
      await expect(page.getByTestId('resume-deal').first()).toBeVisible();
      await scan(page);
    } finally {
      await removeLeads([lead!.id]);
    }
  });

  test(`axe: "Mover para…" menu open on the funnel and the design system in the ${theme} theme`, async ({
    page,
  }) => {
    const [lead] = await seedDeals(
      [`E2E Axe Menu ${Date.now()}${Math.floor(Math.random() * 1000)}`],
      'to_diagnose',
    );

    try {
      await open(page, theme, '/funnel', 'Funil');
      await page.getByRole('button', { name: `Mover ${lead!.name} para…` }).click();
      await expect(page.getByRole('menu')).toBeVisible();
      await scan(page);

      await open(page, theme, '/design-system', 'Design System');
      await page
        .getByRole('button', { name: /^Mover .* para…$/ })
        .first()
        .click();
      await expect(page.getByRole('menu')).toBeVisible();
      await scan(page);
    } finally {
      await removeLeads([lead!.id]);
    }
  });

  test(`axe: overlays demo on /design-system in the ${theme} theme`, async ({ page }) => {
    await open(page, theme, '/design-system', 'Design System');

    const section = page.locator('section:has(> #sobreposicoes)');

    await section.scrollIntoViewIfNeeded();

    const toggle = section.getByRole('button', { name: 'Registrar interação' });

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(section.getByLabel('Resumo')).toBeVisible();
    await scan(page);

    const opener = section.getByRole('button', { name: 'Abrir diálogo em etapas' });
    const dialog = page.getByRole('dialog', { name: 'Registrar interação' });

    await opener.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Continuar' }).click();
    await expect(dialog.getByText('Etapa 2 de 2')).toBeFocused(); // focus follows the replaced content
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await scan(page);

    // scoped to the dialog: /design-system has other "Concluir" buttons (reminder demos)
    await dialog.getByRole('button', { name: 'Concluir' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(opener).toBeFocused(); // native <dialog> returns focus to the trigger
  });

  test(`axe: new lead (with Origem) and import in the ${theme} theme`, async ({ page }) => {
    await open(page, theme, '/leads', 'Leads');
    await page.getByRole('button', { name: 'Novo lead' }).click();
    await expect(
      page.getByRole('dialog', { name: 'Novo lead' }).getByLabel('Origem', { exact: true }),
    ).toBeVisible();
    await scan(page);
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.goto('/leads/import');
    await page.getByLabel('Arquivo CSV').setInputFiles('tests/fixtures/leads-e2e.csv');
    await expect(page.getByLabel('Origem dos leads novos')).toBeVisible();
    await scan(page);
  });

  test(`axe: Automação de status section in the ${theme} theme`, async ({ page }) => {
    await open(page, theme, '/settings', 'Configurações');
    await page.locator('#automacao').scrollIntoViewIfNeeded();
    await scan(page, 'div:has(> #automacao)');
  });

  test(`axe: rule and template editors in the ${theme} theme`, async ({ page }) => {
    await open(page, theme, '/settings', 'Configurações');
    for (const [id, dialog] of [
      ['followups', 'Editar regra'],
      ['modelos', 'Editar modelo'],
    ] as const) {
      await page
        .locator(`div:has(> #${id})`)
        .getByRole('button', { name: 'Editar' })
        .first()
        .click();
      await expect(page.getByRole('dialog', { name: dialog })).toBeVisible();
      await scan(page);
      await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });
}

// Collapsed sidebar (the expanded one is covered by the route scans above).
for (const theme of ['light', 'dark'] as const) {
  test(`axe: collapsed sidebar in the ${theme} theme`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'the sidebar is desktop only');

    await page.addInitScript(() => localStorage.setItem('sidebar', 'collapsed'));
    await open(page, theme, '/', 'Resumo');
    await expect(page.getByRole('button', { name: 'Expandir menu' })).toBeVisible();
    await scan(page, 'aside');
  });
}

// The whole /design-system page (all demos), in both themes.
for (const theme of ['light', 'dark'] as const) {
  test(`axe: full /design-system in the ${theme} theme`, async ({ page }) => {
    await open(page, theme, '/design-system', 'Design System');
    await scan(page);
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`axe: deal page in the ${theme} theme`, async ({ page }) => {
    const [lead] = await seedDeals(
      [`E2E Axe Negociacao ${Date.now()}${Math.floor(Math.random() * 1000)}`],
      'to_diagnose',
    );

    try {
      await query(
        `insert into interactions (lead_id, deal_id, type, direction, summary, occurred_at, created_by)
         values ($1, $2, 'call', 'outbound', 'Ligação de teste', now() - interval '1 day', 'mcp')`,
        [lead!.id, lead!.dealId],
      );
      await open(page, theme, `/funnel/${lead!.dealId}`, lead!.name);
      await scan(page);

      // expanded: both creation forms open, 44 px triggers
      for (const name of ['Registrar interação', 'Novo lembrete']) {
        const trigger = page.getByRole('button', { name, exact: true });

        expect((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await trigger.click();
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      }

      await scan(page);

      // the embedded lead: below md it is on its own tab; its nested tabs open one by one
      if (page.viewportSize()!.width < 768) {
        await page.getByRole('tab', { name: 'Lead', exact: true }).click();
        await scan(page); // the default "Resumo" tab is only visible here on mobile
      }

      for (const name of ['Dados', 'Negociações']) {
        await page
          .locator('section[aria-labelledby="deal-lead"]')
          .getByRole('tab', { name })
          .click();
        await scan(page);
      }

      // below md the timeline is on its own tab
      if (page.viewportSize()!.width < 768) {
        await page.getByRole('tab', { name: 'Linha do tempo' }).click();
        await expect(page.getByRole('region', { name: 'Linha do tempo' })).toBeVisible();
        await scan(page);
      }
    } finally {
      await removeLeads([lead!.id]);
    }
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`axe: postpone deal (dialog and banner) in the ${theme} theme`, async ({ page }) => {
    const [lead] = await seedDeals(
      [`E2E Axe Adiar ${Date.now()}${Math.floor(Math.random() * 1000)}`],
      'to_diagnose',
    );

    try {
      await open(page, theme, `/funnel/${lead!.dealId}`, lead!.name);
      await page.getByRole('button', { name: 'Adiar negociação' }).click();
      await expect(page.getByRole('dialog', { name: 'Adiar negociação' })).toBeVisible();
      await scan(page);
      await page.keyboard.press('Escape');

      await query(
        'update deals set snoozed_until = current_date + 10, snoozed_at = now() where id = $1',
        [lead!.dealId],
      );
      await page.reload();
      await expect(page.getByText(/Adiada até/)).toBeVisible();
      await scan(page);
    } finally {
      await removeLeads([lead!.id]);
    }
  });
}
