import {
  BarChart3,
  CalendarDays,
  Columns3,
  type LucideIcon,
  Menu,
  Settings,
  Users,
  Workflow,
} from 'lucide-react';

import { type Messages } from '@/lib/i18n/messages';

export interface NavItem {
  href: string;
  Icon: LucideIcon;
  /**
   * Its name is `m.nav.items[key]`.
   */
  key: keyof Messages['nav']['items'];
}

const summaryNav: NavItem = { href: '/', key: 'overview', Icon: BarChart3 };
const funnelNav: NavItem = { href: '/funnel', key: 'funnel', Icon: Columns3 };
const leadsNav: NavItem = { href: '/leads', key: 'leads', Icon: Users };
const calendarNav: NavItem = { href: '/calendar', key: 'calendar', Icon: CalendarDays };
const automationNav: NavItem = { href: '/automation', key: 'automation', Icon: Workflow };
const moreItem: NavItem = { href: '/more', key: 'more', Icon: Menu };

export const settingsNav: NavItem = {
  href: '/settings',
  key: 'settings',
  Icon: Settings,
};

/**
 * Bottom bar (< 1024px): 4 destinations plus "Mais".
 */
export const mobileNav: NavItem[] = [summaryNav, funnelNav, leadsNav, calendarNav, moreItem];

/**
 * What the "Mais" page lists (and what keeps "Mais" active in the bottom bar).
 */
export const moreNav: NavItem[] = [automationNav, settingsNav];

/**
 * Sidebar (≥ 1024px): Settings lives in its bottom block, not here.
 */
export const desktopNav: NavItem[] = [summaryNav, funnelNav, leadsNav, calendarNav, automationNav];

export const isActive = (href: string, pathname: string): boolean =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
