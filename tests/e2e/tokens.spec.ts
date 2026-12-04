import { expect, test } from '@playwright/test';

import { query } from './db';

test('create token → copy once → use → revoke', async ({ page, request }, info) => {
  const name = `e2e-token-${Date.now()}-${info.project.name}`;

  await page.goto('/api/e2e/login?next=/settings');
  await page.getByLabel('Nome do token').fill(name);
  await page.getByRole('button', { name: 'Criar token' }).click();

  const box = page.getByTestId('new-token');

  await expect(box).toBeVisible();

  const token = (await box.locator('code').innerText()).trim();

  expect(token).toMatch(/^lcrm_/);

  // only the hash stays in the database
  const [row] = await query<{ token_hash: string }>(
    'select token_hash from api_tokens where name = $1',
    [name],
  );

  expect(row!.token_hash).not.toContain(token);

  const ok = await request.get('/api/v1/api-usage/today', {
    headers: { authorization: `Bearer ${token}` },
  });

  expect(ok.status()).toBe(403); // created with `read` only: the prospecting scope is missing

  const leads = await request.get('/api/v1/leads?limit=1', {
    headers: { authorization: `Bearer ${token}` },
  });

  expect(leads.status()).toBe(200);

  // after reloading, the full text no longer shows
  await page.reload();
  await expect(page.getByTestId('new-token')).toHaveCount(0);
  await expect(page.getByText(token)).toHaveCount(0);

  const line = page.getByRole('row', { name: new RegExp(name) });

  await expect(line).toContainText(token.slice(0, 8));

  await line.getByRole('button', { name: `Revogar ${name}` }).click();
  await expect(line.getByText('Revogado')).toBeVisible();

  const after = await request.get('/api/v1/leads?limit=1', {
    headers: { authorization: `Bearer ${token}` },
  });

  expect(after.status()).toBe(401);
  await query('delete from api_tokens where name = $1', [name]);
});
