import { expect, type Locator, type Page, test } from '@playwright/test';

import { query, removeLeads, seedDeals } from './db';

const stamp = (): string => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const created: string[] = [];

test.afterEach(async () => {
  await removeLeads(created.splice(0));
});

async function seedLead(name: string): Promise<{ dealId?: string; id: string; name: string }> {
  const [row] = await seedDeals([name], 'to_contact');

  created.push(row!.id);

  return row!;
}

const addInteraction = (
  leadId: string,
  dealId: string | undefined,
  summary: string,
  backdated: boolean,
) =>
  query(
    `insert into interactions (lead_id, deal_id, type, direction, summary, occurred_at, recorded_at, created_by)
     values ($1, $2, 'call', 'outbound', $3, now() - interval '10 days', ${backdated ? 'now()' : 'null'}, 'mcp')`,
    [leadId, dealId ?? null, summary],
  );

const badge = (scope: Locator | Page): Locator =>
  scope.getByRole('button', { name: 'Data retroativa' });

test('reminders: only a backdated completion shows the badge, with "Concluído em" and the tooltip', async ({
  page,
}) => {
  const tag = stamp();
  const lead = await seedLead(`E2E Retroativo ${tag}`);

  await query(
    `insert into reminders (lead_id, title, due_at, status, completed_at, recorded_at) values
       ($1, $2, now() - interval '5 days', 'done', now() - interval '4 days', now()),
       ($1, $3, now() - interval '5 days', 'done', now() - interval '1 hour', null)`,
    [lead.id, `Antigo ${tag}`, `Normal ${tag}`],
  );
  await page.goto('/api/e2e/login?next=/reminders?tab=done');

  const old = page.getByTestId('reminder').filter({ hasText: `Antigo ${tag}` });
  const normal = page.getByTestId('reminder').filter({ hasText: `Normal ${tag}` });

  await expect(normal).toBeVisible();
  await expect(badge(normal)).toHaveCount(0);
  await expect(normal).not.toContainText('Concluído em');
  await expect(old).toContainText('Concluído em');
  await expect(badge(old)).toBeVisible();

  const tip = old.getByRole('tooltip');

  // while closed the tooltip stays in the accessibility tree only (sr-only)
  await expect(tip).toHaveAttribute('data-state', 'closed');
  await expect(tip).toContainText('Registrado em');
  await expect(badge(old)).toHaveAccessibleDescription(/^Registrado em /);

  // hover opens it and the pointer can move onto the tooltip without closing it
  await badge(old).hover();
  await expect(tip).toHaveAttribute('data-state', 'open');
  await tip.hover();
  await expect(tip).toHaveAttribute('data-state', 'open');
  await badge(old).hover();
  // Escape closes it even while the pointer stays on the badge
  await badge(old).focus();
  await page.keyboard.press('Escape');
  await expect(tip).toHaveAttribute('data-state', 'closed');

  // keyboard focus opens it, Tab away (blur) closes it
  await page.mouse.move(0, 0);
  await old.getByRole('link', { name: lead.name }).focus();
  await page.keyboard.press('Tab');
  await expect(badge(old)).toBeFocused();
  await expect(tip).toHaveAttribute('data-state', 'open');
  await page.keyboard.press('Tab');
  await expect(tip).toHaveAttribute('data-state', 'closed');
});

test('lead page and deal page show the badge only on the backdated interaction', async ({
  page,
}) => {
  const tag = stamp();
  const lead = await seedLead(`E2E Retro Timeline ${tag}`);

  await addInteraction(lead.id, lead.dealId, `Ligação antiga ${tag}`, true);
  await addInteraction(lead.id, lead.dealId, `Ligação normal ${tag}`, false);

  await page.goto(`/api/e2e/login?next=/leads/${lead.id}`);
  await page.getByRole('tab', { name: /Interações/ }).click();

  const old = page.getByRole('listitem').filter({ hasText: `Ligação antiga ${tag}` });
  const normal = page.getByRole('listitem').filter({ hasText: `Ligação normal ${tag}` });

  await expect(badge(old)).toBeVisible();
  await expect(badge(normal)).toHaveCount(0);
  await badge(old).click();
  await expect(old.getByRole('tooltip')).toHaveAttribute('data-state', 'open');
  await expect(old.getByRole('tooltip')).toContainText('Registrado em');

  // the interaction form has no field for the entry date: the UI cannot backdate
  const form = page.locator('form', {
    has: page.getByRole('button', { name: 'Registrar interação' }),
  });

  await expect(form.getByRole('button', { name: 'Registrar interação' })).toBeVisible();
  await expect(
    form.locator(
      'input[type="datetime-local"], input[type="date"][name*="occurred"], [name*="occurred"]',
    ),
  ).toHaveCount(0);

  await page.goto(`/api/e2e/login?next=/funnel/${lead.dealId}`);

  const main = page.getByRole('main');

  await expect(main.getByRole('heading', { level: 1, name: lead.name })).toBeVisible();

  // below md the timeline lives in its own tab
  if (page.viewportSize()!.width < 768) {
    await page.getByRole('tab', { name: 'Linha do tempo' }).click();
  }

  await expect(badge(main)).toHaveCount(1);
  await badge(main).click();
  await expect(main.getByRole('tooltip')).toHaveAttribute('data-state', 'open');
  await expect(main.getByRole('tooltip')).toContainText('Registrado em');
});
