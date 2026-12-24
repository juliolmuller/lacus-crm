'use client';

import { createContext, type ReactNode, use, useEffect, useMemo, useState } from 'react';

import { DEFAULT_LOCALE, type Locale, LOCALE_COOKIE, LOCALES } from '@/lib/i18n/config';
import { createFormat, type Format } from '@/lib/i18n/format';
import { catalogs, type Messages } from '@/lib/i18n/messages';

interface I18n {
  format: Format;
  locale: Locale;
  m: Messages;
  setLocale: (locale: Locale) => void;
}

const I18nContext = createContext<I18n | null>(null);

/**
 * Supported locale in the cookie, if any.
 */
export const cookieLocale = (): Locale | undefined => {
  const value = document.cookie
    .split('; ')
    .find((c) => c.startsWith(`${LOCALE_COOKIE}=`))
    ?.slice(LOCALE_COOKIE.length + 1);

  return LOCALES.find((l) => l === value);
};

/**
 * Language of the client tree. It hydrates with the locale the server rendered
 * and follows it on every refresh. Both catalogs ship with the app: the cached
 * `/~offline` page may be in the language of the day it was stored, and the
 * cookie corrects it after mount, with no network.
 */
export function I18nProvider({
  locale: serverLocale,
  children,
}: {
  children?: ReactNode;
  locale: Locale;
}): React.JSX.Element {
  const [locale, setLocale] = useState(serverLocale);
  const [seen, setSeen] = useState(serverLocale);

  // a refresh brought another locale from the server
  if (seen !== serverLocale) {
    setSeen(serverLocale);
    setLocale(serverLocale);
  }

  useEffect(() => {
    const saved = cookieLocale();

    // eslint-disable-next-line @eslint-react/set-state-in-effect -- the cookie is only readable on the client, after hydration
    if (saved) setLocale(saved);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo(
    () => ({ locale, setLocale, m: catalogs[locale], format: createFormat(locale) }),
    [locale],
  );

  return <I18nContext value={value}>{children}</I18nContext>;
}

function useI18n(): I18n {
  const ctx = use(I18nContext);

  if (!ctx) throw new Error('I18nProvider is missing');

  return ctx;
}

export const useLocale = (): Locale => useI18n().locale;
export const useSetLocale = (): ((locale: Locale) => void) => useI18n().setLocale;

/**
 * Catalog of the current language (Server Components use `getMessages`).
 */
export const useMessages = (): Messages => useI18n().m;

/**
 * Date, number and money formats of the current language (Server Components use
 * `getFormat`).
 */
export const useFormat = (): Format => useI18n().format;

/**
 * Help text of the fields typed in the Brazilian format whatever the language
 * (docs/DECISIONS.md "Runtime language"). In pt-BR they need none.
 */
export function useInputHint(): { date?: string; integer?: string; money?: string } {
  const { locale, m } = useI18n();

  return locale === DEFAULT_LOCALE
    ? {}
    : {
        date: m.common.dateInputHint,
        integer: m.common.integerInputHint,
        money: m.common.moneyInputHint,
      };
}
