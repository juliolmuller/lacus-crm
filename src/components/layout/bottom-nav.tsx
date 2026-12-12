'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { cn } from '@/lib/utils';

import { isActive, mobileNav, moreNav } from './nav';

/**
 * "Mais" is also active on the routes that live inside it.
 */
const moreRoutes = moreNav.map(({ href }) => href);

/**
 * Bar with the 5 items, targets ≥ 44px. No position of its own: whoever uses it
 * decides (fixed in the shell, framed in the design guide).
 */
export function BottomNavBar({
  pathname,
  label = 'Principal',
  className,
}: {
  className?: string;
  label?: string;
  pathname: string;
}): React.JSX.Element {
  return (
    <nav
      aria-label={label}
      className={cn('border-t border-border bg-surface-1 pb-(--safe-bottom)', className)}
    >
      <ul className="grid grid-cols-5">
        {mobileNav.map(({ href, label, Icon }) => {
          const active =
            isActive(href, pathname)
            || (href === '/more' && moreRoutes.some((r) => isActive(r, pathname)));

          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-14 min-w-11 flex-col items-center justify-center gap-0.5 text-label',
                  active ? 'text-primary' : 'text-text-muted',
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Bottom navigation (< 1024px), fixed, respecting safe-area-inset.
 */
export function BottomNav(): React.JSX.Element {
  return (
    <BottomNavBar pathname={usePathname()} className="fixed inset-x-0 bottom-0 z-20 lg:hidden" />
  );
}
