import { describe, expect, it } from 'vitest';

import { desktopNav, isActive, mobileNav, moreNav, settingsNav } from '@/components/layout/nav';

const labels = (items: Array<{ label: string }>): string[] => items.map((item) => item.label);

describe('nav', () => {
  it('orders the desktop navigation without Configurações', () => {
    expect(labels(desktopNav)).toEqual(['Resumo', 'Funil', 'Leads', 'Calendário', 'Automação']);
  });

  it('orders the bottom bar with "Mais" last', () => {
    expect(labels(mobileNav)).toEqual(['Resumo', 'Funil', 'Leads', 'Calendário', 'Mais']);
  });

  it('keeps Automação and Configurações under "Mais"', () => {
    expect(labels(moreNav)).toEqual(['Automação', 'Configurações']);
    expect(moreNav[1]).toBe(settingsNav);
  });

  it('points to the renamed pages', () => {
    const hrefs = Object.fromEntries([...desktopNav, ...moreNav].map((i) => [i.label, i.href]));

    expect(hrefs).toMatchObject({ Calendário: '/calendar', Automação: '/automation' });
  });

  it('isActive covers Configurações subroutes', () => {
    expect(isActive(settingsNav.href, '/settings')).toBe(true);
    expect(isActive(settingsNav.href, '/settings/abc')).toBe(true);
    expect(isActive(settingsNav.href, '/settings-x')).toBe(false);
  });

  it('isActive covers /calendar and /automation and their subroutes', () => {
    for (const href of ['/calendar', '/automation']) {
      expect(isActive(href, href)).toBe(true);
      expect(isActive(href, `${href}/x`)).toBe(true);
      expect(isActive(href, `${href}-x`)).toBe(false);
    }
    expect(isActive('/calendar', '/reminders')).toBe(false);
  });
});
