import { type Metadata } from 'next';

import { terms } from '@/lib/i18n/content/terms';
import { getFormat, getLocale } from '@/lib/i18n/server';

import { CONTACT_EMAIL, publicMetadata, RESPONSIBLE, UPDATED_AT } from '../site';

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = terms[await getLocale()];

  return publicMetadata('/terms', title, description);
}

export default async function TermsPage(): Promise<React.JSX.Element> {
  const [locale, format] = await Promise.all([getLocale(), getFormat()]);

  return terms[locale].body({
    email: CONTACT_EMAIL,
    responsible: RESPONSIBLE,
    updatedAt: format.dayLong(UPDATED_AT),
  });
}
