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
