'use client';

import { PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';

import { Logo } from '@/components/brand/logo';
import { useMessages } from '@/components/i18n/i18n-provider';
import { cn } from '@/lib/utils';

import { LogoutButton } from './logout-button';
import { desktopNav, isActive, type NavItem, settingsNav } from './nav';

function SidebarLink({
  item: { href, key, Icon },
  pathname,
  collapsed,
}: {
  collapsed: boolean;
  item: NavItem;
  pathname: string;
}): React.JSX.Element {
  const m = useMessages();
  const active = isActive(href, pathname);
  const label = m.nav.items[key];

  return (
    <Link
      href={href}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-11 items-center gap-3 rounded-md px-3 text-body transition-colors duration-(--duration-fast)',
        active
          ? 'bg-surface-3 font-medium text-text'
          : 'text-text-muted hover:bg-surface-3 hover:text-text',
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      {!collapsed && label}
    </Link>
  );
}

/**
 * Collapsible sidebar (≥ 1024px). The icon-only collapse toggle sits in the
 * header next to the logo (below the mark when collapsed). `footer` receives
 * the copyright, rendered on the server. Settings sits in the bottom block,
 * above Sair.
 */
export function Sidebar({ footer }: { footer: ReactNode }): React.JSX.Element {
  const m = useMessages();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line @eslint-react/set-state-in-effect -- reads the saved value on the client only
      setCollapsed(localStorage.getItem('sidebar') === 'collapsed');
    } catch {
      // localStorage unavailable (private browsing or blocked): goes on with the default
    }
  }, []);

  const toggle = (): void => {
    setCollapsed(!collapsed);

    try {
      localStorage.setItem('sidebar', collapsed ? 'open' : 'collapsed');
    } catch {
      // localStorage unavailable (private browsing or blocked): goes on with the default
    }
  };

  const toggleLabel = collapsed ? m.nav.expand : m.nav.collapse;

  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-surface-1 transition-[width] duration-(--duration-slow) lg:flex',
        collapsed ? 'w-16' : 'w-60',
      )}
    >
      {/* overflow-hidden: the layout switches at once while the width still animates; shrink-0 keeps it from being squeezed (overflow drops the auto min-height) */}
      <div
        className={cn(
          'flex shrink-0 items-center justify-between overflow-hidden',
          collapsed ? 'flex-col gap-1 px-2 py-2' : 'h-14 px-3',
        )}
      >
        <Link href="/" aria-label={m.common.homeLink}>
          <Logo variant={collapsed ? 'mark' : 'lockup'} size={24} />
        </Link>
        <button
          type="button"
          onClick={toggle}
          aria-label={toggleLabel}
          title={toggleLabel}
          aria-expanded={!collapsed}
          className="flex size-11 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-surface-3 hover:text-text"
        >
          {collapsed ? (
            <PanelLeftOpen className="size-5" aria-hidden />
          ) : (
            <PanelLeftClose className="size-5" aria-hidden />
          )}
        </button>
      </div>
      <div className="px-2">
        <button
          type="button"
          onClick={() => dispatchEvent(new Event('open-palette'))}
          title={collapsed ? m.nav.searchShortcut : undefined}
          aria-label={collapsed ? m.nav.searchShortcut : undefined}
          className="flex h-11 w-full items-center gap-3 rounded-md border border-border px-3 text-body text-text-muted hover:bg-surface-3 hover:text-text"
        >
          <Search className="size-5 shrink-0" aria-hidden />
          {!collapsed && (
            <>
              {m.nav.search}
              <kbd className="ml-auto text-label">Ctrl K</kbd>
            </>
          )}
        </button>
      </div>
      <nav aria-label={m.nav.main} className="flex flex-1 flex-col gap-1 px-2 py-2">
        {desktopNav.map((item) => (
          <SidebarLink key={item.href} item={item} pathname={pathname} collapsed={collapsed} />
        ))}
      </nav>
      <div className="flex flex-col gap-2 border-t border-border p-2">
        <nav aria-label={m.nav.secondary} className="flex flex-col">
          <SidebarLink item={settingsNav} pathname={pathname} collapsed={collapsed} />
        </nav>
        <LogoutButton iconOnly={collapsed} />
        {!collapsed && <div className="px-3 pb-1">{footer}</div>}
      </div>
    </aside>
  );
}
