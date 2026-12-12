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

export interface NavItem {
  href: string;
  Icon: LucideIcon;
  label: string;
}

const summaryNav: NavItem = { href: '/', label: 'Resumo', Icon: BarChart3 };
const funnelNav: NavItem = { href: '/funnel', label: 'Funil', Icon: Columns3 };
const leadsNav: NavItem = { href: '/leads', label: 'Leads', Icon: Users };
const calendarNav: NavItem = { href: '/calendar', label: 'Calendário', Icon: CalendarDays };
const automationNav: NavItem = { href: '/automation', label: 'Automação', Icon: Workflow };
const moreItem: NavItem = { href: '/more', label: 'Mais', Icon: Menu };

export const settingsNav: NavItem = {
  href: '/settings',
  label: 'Configurações',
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
