import { expect, type Locator, type Page, test } from '@playwright/test';

const cursorOf = (el: Locator): Promise<string> => el.evaluate((e) => getComputedStyle(e).cursor);

async function clickCenter(page: Page, el: Locator): Promise<void> {
  const box = await el.boundingBox();

  if (!box) throw new Error('no bounding box');

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test('cursor states on the design system', async ({ page }) => {
  await page.goto('/api/e2e/login?next=/design-system');

  const demo = page.getByTestId('cursor-demo');
  const active = demo.getByRole('button', { name: 'Ativo' });
  const disabled = demo.getByRole('button', { name: 'Desabilitado' });
  const busy = demo.getByRole('button', { name: 'Salvando' });

  await active.scrollIntoViewIfNeeded();
  expect(await cursorOf(active)).toBe('pointer');
  expect(await cursorOf(demo.getByRole('button', { name: 'Editar exemplo' }))).toBe('pointer');
  expect(await cursorOf(disabled)).toBe('not-allowed');
  expect(await cursorOf(demo.getByRole('button', { name: 'Arrastar exemplo' }))).toBe('grab');
  expect(await cursorOf(demo.getByText('Ver detalhes'))).toBe('pointer');
  expect(await cursorOf(demo.getByText('Lembrar escolha'))).toBe('pointer');
  expect(await cursorOf(demo.getByText('Opção indisponível'))).toBe('not-allowed');

  const trigger = demo.getByRole('button', { name: 'Ações do exemplo' });

  expect(await cursorOf(trigger)).toBe('pointer');
  await trigger.click();
  // `all()` does not wait: without this, an unrendered menu would make the loop below pass vacuously.
  await expect(page.getByRole('menuitem').first()).toBeVisible();
  for (const item of await page.getByRole('menuitem').all()) {
    expect(await cursorOf(item)).toBe('pointer');
  }
  await page.keyboard.press('Escape');

  expect(await busy.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');

  const underBusy = await busy.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);

    return hit ? getComputedStyle(hit).cursor : '';
  });

  expect(underBusy).not.toBe('pointer');

  await clickCenter(page, disabled);
  await clickCenter(page, busy);
  await expect(demo.getByText('Cliques: 0')).toBeVisible();
  await active.click();
  await expect(demo.getByText('Cliques: 1')).toBeVisible();
});

test('cursors keep working outside the demo', async ({ page }) => {
  await page.goto('/api/e2e/login?next=/leads');
  await expect(page.getByRole('heading', { name: 'Leads', level: 1 })).toBeVisible();
  // The `summary` styled with `buttonVariants` (no `cursor-pointer` class anymore).
  expect(await cursorOf(page.locator('summary', { hasText: 'Colunas' }))).toBe('pointer');
});
