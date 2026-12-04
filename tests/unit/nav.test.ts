import { describe, expect, it } from 'vitest';

import { desktopNav, isActive, moreNav, settingsNav } from '@/components/layout/nav';

describe('nav', () => {
  it('removes Configurações from the desktop navigation', () => {
    expect(desktopNav.map((item) => item.label)).toEqual([
      'Início',
      'Leads',
      'Funil',
      'Lembretes',
      'Fila',
    ]);
  });

  it('keeps Configurações under "Mais"', () => {
    expect(moreNav.map((item) => item.label)).toEqual(['Fila', 'Configurações']);
    expect(moreNav[1]).toBe(settingsNav);
  });

  it('isActive covers Configurações subroutes', () => {
    expect(isActive(settingsNav.href, '/settings')).toBe(true);
    expect(isActive(settingsNav.href, '/settings/abc')).toBe(true);
    expect(isActive(settingsNav.href, '/settings-x')).toBe(false);
  });
});
