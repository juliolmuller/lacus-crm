import { type Metadata } from 'next';

import { privacy } from '@/lib/i18n/content/privacy';
import { getFormat, getLocale } from '@/lib/i18n/server';

import { CONTACT_EMAIL, PRIVACY_UPDATED_AT, publicMetadata, RESPONSIBLE } from '../site';

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = privacy[await getLocale()];

  return publicMetadata('/privacy', title, description);
}

export default async function PrivacyPage(): Promise<React.JSX.Element> {
  const [locale, format] = await Promise.all([getLocale(), getFormat()]);

  return privacy[locale].body({
    email: CONTACT_EMAIL,
    responsible: RESPONSIBLE,
    updatedAt: format.dayLong(PRIVACY_UPDATED_AT),
  });
}
