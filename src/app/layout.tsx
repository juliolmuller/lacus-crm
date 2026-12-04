import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import { type Metadata, type Viewport } from 'next';
import { headers } from 'next/headers';
import { NuqsAdapter } from 'nuqs/adapters/next/app';

import { WebAnalytics } from '@/components/analytics/web-analytics';
import { PwaProvider } from '@/components/pwa/pwa-provider';
import { Toaster } from '@/components/ui/toaster';
import { analyticsEnabled } from '@/lib/analytics/before-send';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Lacus CRM', template: '%s · Lacus CRM' },
  description: 'CRM de prospecção da Lacus Solutions',
  applicationName: 'Lacus CRM',
  icons: {
    icon: [
      { url: '/brand/icon.svg', type: 'image/svg+xml' },
      { url: '/brand/favicon.ico', sizes: '32x32' },
    ],
    apple: '/brand/apple-touch-icon.png',
  },
};

export const viewport: Viewport = { themeColor: '#0B0D10', viewportFit: 'cover' };

// Applies the saved theme and density before hydration (avoids a flash). "system" follows prefers-color-scheme, including when the system changes theme later.
const THEME_SCRIPT = `try{var t=localStorage.getItem('theme')||'system';document.documentElement.dataset.theme=t==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):t;var d=localStorage.getItem('density');document.documentElement.dataset.density=d==='compact'||d==='comfortable'?d:(matchMedia('(min-width: 1024px)').matches?'compact':'comfortable');matchMedia('(prefers-color-scheme: light)').addEventListener('change',function(e){try{if((localStorage.getItem('theme')||'system')==='system')document.documentElement.dataset.theme=e.matches?'light':'dark'}catch(x){}})}catch(e){}`;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.JSX.Element> {
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    <html
      lang="pt-BR"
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
          // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml -- constant theme script that must run before paint
          dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
        />
      </head>
      <body>
        <PwaProvider>
          <NuqsAdapter>{children}</NuqsAdapter>
        </PwaProvider>
        <Toaster />
        {analyticsEnabled(process.env) && <WebAnalytics />}
      </body>
    </html>
  );
}
