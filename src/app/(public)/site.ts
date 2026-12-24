import { type Metadata } from 'next';

export const RESPONSIBLE = 'Júlio do Lago Müller';
export const CONTACT_EMAIL = 'juliodolago@gmail.com';
export const UPDATED_AT = '2026-11-21';
export const PRIVACY_UPDATED_AT = '2026-11-28';

/**
 * Public pages metadata; absolute URLs derive from NEXT_PUBLIC_APP_URL. The
 * Open Graph locale is the default language: crawlers carry no cookie.
 */
export function publicMetadata(path: string, title: string, description: string): Metadata {
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'),
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      locale: 'pt_BR',
      siteName: 'Lacus CRM',
      url: path,
      title,
      description,
    },
  };
}
