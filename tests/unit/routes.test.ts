import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { desktopNav, mobileNav, moreNav, settingsNav } from '@/components/layout/nav';

const manifestModule = await import('@/app/manifest.webmanifest/route');

const APP_DIR = join(process.cwd(), 'src/app');
const GROUPS = ['(app)', '(public)'];

/**
 * Whether a `page.tsx` exists for the path, ignoring the query string and hash.
 */
const hasPage = (url: string): boolean => {
  const path = url.split(/[?#]/)[0] ?? '';
  const segments = path === '/' ? ['(home)'] : path.split('/').filter(Boolean);

  return GROUPS.some((group) => existsSync(join(APP_DIR, group, ...segments, 'page.tsx')));
};

describe('routes', () => {
  it('every navigation href resolves to a page', () => {
    const hrefs = [...mobileNav, ...desktopNav, ...moreNav, settingsNav].map((item) => item.href);

    for (const href of hrefs) expect(hasPage(href), href).toBe(true);
  });

  it('every manifest shortcut resolves to a page', async () => {
    const manifest = (await manifestModule.GET().json()) as { shortcuts: Array<{ url: string }> };

    expect(manifest.shortcuts.length).toBeGreaterThan(0);
    for (const { url } of manifest.shortcuts) expect(hasPage(url), url).toBe(true);
  });

  it('keeps no retired route folder', () => {
    const old = [
      'funil',
      'fila',
      'lembretes',
      'configuracoes',
      'mais',
      'sobre',
      'privacidade',
      'termos',
      // renamed by #140: the pages are /calendar and /automation (REST/MCP paths are unchanged)
      'reminders',
      'queue',
    ];

    for (const segment of old) {
      for (const group of GROUPS) expect(existsSync(join(APP_DIR, group, segment))).toBe(false);
    }
    expect(existsSync(join(APP_DIR, '(app)', 'leads', 'importar'))).toBe(false);
  });
});
