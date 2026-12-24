'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';

import { setLocaleAction } from '@/app/(app)/settings/actions';
import {
  cookieLocale,
  useLocale,
  useMessages,
  useSetLocale,
} from '@/components/i18n/i18n-provider';
import { Segmented } from '@/components/ui/segmented';
import { type Locale, LOCALE_NAMES, LOCALES } from '@/lib/i18n/config';

/**
 * Language of the interface. The client text changes on the click; the refresh
 * then brings the server-rendered text in the language stored in the cookie.
 */
export function LanguageSelector(): React.JSX.Element {
  const m = useMessages();
  const locale = useLocale();
  const setLocale = useSetLocale();
  const router = useRouter();
  const [pending, start] = useTransition();

  const choose = (next: Locale): void => {
    // the cookie decides: another tab may have changed it since this one rendered
    if (pending || (next === locale && next === cookieLocale())) return;

    const failed = (error: string): void => {
      // back to the cookie: another tab may have changed it during the request, or
      // only the response got lost
      const saved = cookieLocale();

      setLocale(saved);

      if (saved !== next) toast.error(error);

      if (saved === locale) return;

      // offline, a refresh would replace the page with the offline one
      if (navigator.onLine) router.refresh();
      else window.addEventListener('online', () => router.refresh(), { once: true });
    };

    setLocale(next);
    start(async () => {
      try {
        const r = await setLocaleAction(next);

        if (r.ok) router.refresh();
        else failed(r.error);
      } catch {
        failed(m.settings.appearance.languageFailed);
      }
    });
  };

  return (
    <Segmented
      label={m.settings.appearance.language}
      value={locale}
      busy={pending}
      options={LOCALES.map((value) => ({ value, lang: value, content: LOCALE_NAMES[value] }))}
      onChange={choose}
    />
  );
}
