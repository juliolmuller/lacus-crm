import { expect, test } from '@playwright/test';

import { query } from './db';

test('status automation: saves the modes and keeps them after reloading', async ({ page }) => {
  try {
    await page.goto('/api/e2e/login?next=/settings');

    const section = page.locator('div:has(> #automacao)');
    const group = (name: RegExp): ReturnType<typeof section.getByRole> =>
      section.getByRole('group', { name });
    const outbound = group(/interação enviada/);
    const inbound = group(/resposta do lead/);
    const stage = group(/mover a negociação/);

    await expect(outbound.getByRole('radio', { name: 'Perguntar' })).toBeChecked();
    await expect(inbound.getByRole('radio', { name: 'Perguntar' })).toBeChecked();
    await expect(stage.getByRole('radio', { name: 'Aplicar automaticamente' })).toBeChecked();

    await expect(async () => {
      await outbound.getByText('Aplicar automaticamente').click();
      await expect(outbound.getByRole('radio', { name: 'Aplicar automaticamente' })).toBeChecked({
        timeout: 1000,
      });
    }).toPass(); // the click only counts after hydration
    await inbound.getByText('Não aplicar').click();
    await stage.getByText('Perguntar').click();

    const box = await outbound.locator('label').first().boundingBox();

    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

    await section.getByRole('button', { name: 'Salvar automação' }).click();
    await expect(page.getByText('Automação de status salva')).toBeVisible();

    await page.reload();
    await expect(outbound.getByRole('radio', { name: 'Aplicar automaticamente' })).toBeChecked();
    await expect(inbound.getByRole('radio', { name: 'Não aplicar' })).toBeChecked();
    await expect(stage.getByRole('radio', { name: 'Perguntar' })).toBeChecked();
  } finally {
    await query("DELETE FROM settings WHERE key = 'status_automation'");
  }
});

test('Calendar notifications: saves the minutes, keeps them after reloading and refuses text', async ({
  page,
}) => {
  try {
    await page.goto('/api/e2e/login?next=/settings');

    const minutes = page.getByLabel('Avisos do Calendar (minutos antes)');
    const save = page.getByRole('button', { name: 'Salvar avisos' });

    await expect(minutes).toHaveValue('10, 0');
    await expect(async () => {
      await minutes.fill('30, 5');
      await save.click(); // before hydration the click may be lost
      await expect(page.getByText('Lembretes padrão salvos')).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 30_000 });

    await page.reload();
    await expect(minutes).toHaveValue('30, 5');

    await expect(async () => {
      await minutes.fill('30, abc');
      await save.click();
      await expect(page.getByText('Use minutos inteiros separados por vírgula')).toBeVisible({
        timeout: 3000,
      });
    }).toPass({ timeout: 30_000 });
    await expect(page.getByText('Lembretes padrão salvos')).toHaveCount(0);

    await page.reload();
    await expect(minutes).toHaveValue('30, 5');
  } finally {
    await query("DELETE FROM settings WHERE key = 'calendar_defaults'");
  }
});
