import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import { type Metadata, type Viewport } from 'next';
import { headers } from 'next/headers';
import { NuqsAdapter } from 'nuqs/adapters/next/app';

import { WebAnalytics } from '@/components/analytics/web-analytics';
import { I18nProvider } from '@/components/i18n/i18n-provider';
import { LocaleSync } from '@/components/i18n/locale-sync';
import { PwaProvider } from '@/components/pwa/pwa-provider';
import { Toaster } from '@/components/ui/toaster';
import { analyticsEnabled } from '@/lib/analytics/before-send';
import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALES } from '@/lib/i18n/config';
import { getLocale, getMessages } from '@/lib/i18n/server';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages();

  return {
    title: { default: 'Lacus CRM', template: '%s · Lacus CRM' },
    description: m.common.appDescription,
    applicationName: 'Lacus CRM',
    icons: {
      icon: [
        { url: '/brand/icon.svg', type: 'image/svg+xml' },
        { url: '/brand/favicon.ico', sizes: '32x32' },
      ],
      apple: '/brand/apple-touch-icon.png',
    },
  };
}

export const viewport: Viewport = { themeColor: '#0B0D10', viewportFit: 'cover' };

// Applies the saved theme and density before hydration (avoids a flash). "system" follows prefers-color-scheme, including when the system changes theme later.
const THEME_SCRIPT = `try{var t=localStorage.getItem('theme')||'system';document.documentElement.dataset.theme=t==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):t;var d=localStorage.getItem('density');document.documentElement.dataset.density=d==='compact'||d==='comfortable'?d:(matchMedia('(min-width: 1024px)').matches?'compact':'comfortable');matchMedia('(prefers-color-scheme: light)').addEventListener('change',function(e){try{if((localStorage.getItem('theme')||'system')==='system')document.documentElement.dataset.theme=e.matches?'light':'dark'}catch(x){}})}catch(e){}`;

// Language of the cookie before paint: the cached /~offline page carries the language of the day it was stored. Without a supported value it is the default, as in `parseLocale`. On its own `try`, so neither script stops the other.
const LANG_SCRIPT = `try{var l=document.cookie.split('; ').find(function(c){return c.indexOf(${JSON.stringify(`${LOCALE_COOKIE}=`)})===0});l=l&&l.slice(${LOCALE_COOKIE.length + 1});document.documentElement.lang=${JSON.stringify(LOCALES)}.indexOf(l)>=0?l:${JSON.stringify(DEFAULT_LOCALE)}}catch(e){}`;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.JSX.Element> {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      data-theme="dark"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable}`}
    >
      <head>
        {/* Next only adds crossorigin to the manifest in Vercel preview (SPEC 8) */}
        <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
        <script
          nonce={nonce}
          suppressHydrationWarning
          // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml -- constant theme and language script that must run before paint
          dangerouslySetInnerHTML={{ __html: `${THEME_SCRIPT}${LANG_SCRIPT}` }}
        />
      </head>
      <body>
        <I18nProvider locale={locale}>
          <LocaleSync />
          <PwaProvider>
            <NuqsAdapter>{children}</NuqsAdapter>
          </PwaProvider>
          <Toaster />
        </I18nProvider>
        {analyticsEnabled(process.env) && <WebAnalytics />}
      </body>
    </html>
  );
}
