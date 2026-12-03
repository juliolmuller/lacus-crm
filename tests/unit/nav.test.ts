import { describe, expect, it } from 'vitest';

import { desktopNav, isActive, moreNav, settingsNav } from '@/components/layout/nav';

describe('nav', () => {
  it('tira Configurações da navegação do desktop', () => {
    expect(desktopNav.map((item) => item.label)).toEqual([
      'Início',
      'Leads',
      'Funil',
      'Lembretes',
      'Fila',
    ]);
  });

  it('mantém Configurações em "Mais"', () => {
    expect(moreNav.map((item) => item.label)).toEqual(['Fila', 'Configurações']);
    expect(moreNav[1]).toBe(settingsNav);
  });

  it('isActive cobre subrotas de Configurações', () => {
    expect(isActive(settingsNav.href, '/configuracoes')).toBe(true);
    expect(isActive(settingsNav.href, '/configuracoes/abc')).toBe(true);
    expect(isActive(settingsNav.href, '/configuracoes-x')).toBe(false);
  });
});
