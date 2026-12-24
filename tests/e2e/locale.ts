import { type BrowserContext, type Page } from '@playwright/test';

export type E2eLocale = 'en' | 'pt-BR';

/**
 * Sets the interface language of a browser context through the same cookie the
 * settings screen writes. `baseURL` is the Playwright fixture.
 */
export async function setLocale(
  context: BrowserContext,
  baseURL: string | undefined,
  locale: E2eLocale,
): Promise<void> {
  await context.addCookies([
    { name: 'lacus-locale', value: locale, url: baseURL ?? 'http://localhost:3100' },
  ]);
}

/**
 * Collects uncaught errors and hydration mismatches of a page.
 */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];

  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /hydrat|did not match|Minified React error/i.test(msg.text()))
      errors.push(msg.text());
  });

  return errors;
}
