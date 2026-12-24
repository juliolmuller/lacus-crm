'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { cookieLocale, useLocale, useSetLocale } from './i18n-provider';

/**
 * The language can change in another tab: on coming back to this one, it
 * follows the cookie, client text first and server text with the refresh.
 */
export function LocaleSync(): null {
  const locale = useLocale();
  const setLocale = useSetLocale();
  const router = useRouter();

  useEffect(() => {
    const follow = (): void => {
      const saved = cookieLocale();

      if (document.visibilityState !== 'visible' || !saved || saved === locale) return;

      setLocale(saved);

      if (navigator.onLine) router.refresh();
    };

    document.addEventListener('visibilitychange', follow);
    window.addEventListener('focus', follow);

    return (): void => {
      document.removeEventListener('visibilitychange', follow);
      window.removeEventListener('focus', follow);
    };
  }, [locale, setLocale, router]);

  return null;
}
