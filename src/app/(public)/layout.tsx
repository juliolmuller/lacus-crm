import Link from 'next/link';

import { Copyright } from '@/components/brand/copyright';
import { Logo } from '@/components/brand/logo';
import { getMessages } from '@/lib/i18n/server';

import { CONTACT_EMAIL } from './site';

const LINKS = [
  { href: '/about', key: 'about' },
  { href: '/privacy', key: 'privacy' },
  { href: '/terms', key: 'terms' },
] as const;

/**
 * Public pages (no login): home page, privacy and terms.
 */
export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.JSX.Element> {
  const t = (await getMessages()).publicPages;

  return (
    <div className="flex min-h-dvh flex-col pt-(--safe-top)">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link href="/about" aria-label={t.home}>
            <Logo variant="lockup" size={28} />
          </Link>
          <Link href="/login" className="text-body text-text-muted hover:text-text">
            {t.signIn}
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 text-body [&_a]:underline [&_a]:underline-offset-2 [&_h1]:mb-2 [&_h1]:text-page [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-section [&_li]:mt-1 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </main>
      <footer className="border-t border-border pb-(--safe-bottom)">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-6">
          <nav aria-label={t.nav} className="flex flex-wrap gap-x-5 gap-y-2 text-body">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="text-text-muted hover:text-text">
                {t[l.key]}
              </Link>
            ))}
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-text-muted hover:text-text">
              {t.contact(CONTACT_EMAIL)}
            </a>
          </nav>
          <Copyright />
        </div>
      </footer>
    </div>
  );
}
