import { type Metadata } from 'next';

import { about } from '@/lib/i18n/content/about';
import { getFormat, getLocale } from '@/lib/i18n/server';

import { CONTACT_EMAIL, publicMetadata, RESPONSIBLE, UPDATED_AT } from '../site';

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = about[await getLocale()];

  return publicMetadata('/about', title, description);
}

export default async function AboutPage(): Promise<React.JSX.Element> {
  const [locale, format] = await Promise.all([getLocale(), getFormat()]);

  return about[locale].body({
    email: CONTACT_EMAIL,
    responsible: RESPONSIBLE,
    updatedAt: format.dayLong(UPDATED_AT),
  });
}
