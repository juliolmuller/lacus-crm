import {
  BarChart3,
  Bell,
  Columns3,
  ListChecks,
  type LucideIcon,
  Menu,
  Settings,
  Users,
} from 'lucide-react';

export interface NavItem {
  href: string;
  Icon: LucideIcon;
  label: string;
}

export const mobileNav: NavItem[] = [
  { href: '/', label: 'Início', Icon: BarChart3 },
  { href: '/leads', label: 'Leads', Icon: Users },
  { href: '/funnel', label: 'Funil', Icon: Columns3 },
  { href: '/reminders', label: 'Lembretes', Icon: Bell },
  { href: '/more', label: 'Mais', Icon: Menu },
];

export const settingsNav: NavItem = {
  href: '/settings',
  label: 'Configurações',
  Icon: Settings,
};

export const moreNav: NavItem[] = [
  { href: '/queue', label: 'Fila', Icon: ListChecks },
  settingsNav,
];

export const desktopNav: NavItem[] = [
  ...mobileNav.slice(0, 4),
  ...moreNav.filter(({ href }) => href !== settingsNav.href),
];

export const isActive = (href: string, pathname: string): boolean =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
