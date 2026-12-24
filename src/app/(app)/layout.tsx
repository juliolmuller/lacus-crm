import Link from 'next/link';

import { Copyright } from '@/components/brand/copyright';
import { Logo } from '@/components/brand/logo';
import { BottomNav } from '@/components/layout/bottom-nav';
import { CommandPalette } from '@/components/layout/command-palette';
import { GoogleBanner } from '@/components/layout/google-banner';
import { Sidebar } from '@/components/layout/sidebar';
import { IosInstallHint } from '@/components/pwa/ios-install-hint';
import { SnapshotWarmer } from '@/components/pwa/snapshot-warmer';
import { requireOwner } from '@/lib/auth/dal';
import { getMessages } from '@/lib/i18n/server';

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.JSX.Element> {
  const m = await getMessages();

  await requireOwner();

  return (
    <div className="flex min-h-dvh">
      <Sidebar footer={<Copyright />} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center border-b border-border px-4 pt-(--safe-top) lg:hidden">
          <Link href="/" aria-label={m.common.homeLink}>
            <Logo variant="mark" size={24} />
          </Link>
        </header>
        {/* Pages with a fixed side panel (deal page timeline) reserve its width here, so shell
            notices and the page never run under it; keep these numbers in sync with the offsets
            in deal-detail.tsx. */}
        <main className="flex-1 p-4 pb-[calc(5rem+var(--safe-bottom))] md:has-[[data-side-panel]]:pr-[22.5rem] lg:p-8 lg:pb-8 lg:has-[[data-side-panel]]:pr-[23.5rem] xl:has-[[data-side-panel]]:pr-[29.5rem]">
          <GoogleBanner />
          {children}
        </main>
      </div>
      <BottomNav />
      <CommandPalette />
      <SnapshotWarmer />
      <IosInstallHint />
    </div>
  );
}
