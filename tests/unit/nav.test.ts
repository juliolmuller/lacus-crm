import { describe, expect, it } from 'vitest';

import {
  desktopNav,
  isActive,
  mobileNav,
  moreNav,
  type NavItem,
  settingsNav,
} from '@/components/layout/nav';
import { catalogs } from '@/lib/i18n/messages';

const pt = catalogs['pt-BR'].nav.items;
const { items: en } = catalogs.en.nav;
const labels = (items: NavItem[], names = pt): string[] => items.map((item) => names[item.key]);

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

  it('has English names', () => {
    expect(labels(desktopNav, en)).toEqual([
      'Overview',
      'Pipeline',
      'Leads',
      'Calendar',
      'Automation',
    ]);
    expect(labels(moreNav, en)).toEqual(['Automation', 'Settings']);
  });

  it('points to the renamed pages', () => {
    const hrefs = Object.fromEntries([...desktopNav, ...moreNav].map((i) => [pt[i.key], i.href]));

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
