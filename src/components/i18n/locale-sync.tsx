'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { cookieLocale, useLocale, useSetLocale } from './i18n-provider';

/**
 * The language can change in another tab: on coming back to this one, it
 * follows the cookie, client text first and server text with the refresh (as
 * soon as there is a connection).
 */
export function LocaleSync(): null {
  const locale = useLocale();
  const setLocale = useSetLocale();
  const router = useRouter();
  const staleRef = useRef(false);

  useEffect(() => {
    const refresh = (): void => {
      if (!staleRef.current || !navigator.onLine) return;

      staleRef.current = false;
      router.refresh();
    };
    const follow = (): void => {
      const saved = cookieLocale();

      if (document.visibilityState !== 'visible' || !saved || saved === locale) return;

      setLocale(saved);
      staleRef.current = true;
      refresh();
    };

    document.addEventListener('visibilitychange', follow);
    window.addEventListener('focus', follow);
    window.addEventListener('online', refresh);

    return (): void => {
      document.removeEventListener('visibilitychange', follow);
      window.removeEventListener('focus', follow);
      window.removeEventListener('online', refresh);
    };
  }, [locale, setLocale, router]);

  return null;
}
