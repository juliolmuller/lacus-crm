/**
 * Runtime language of the interface (docs/DECISIONS.md "Runtime language"). The
 * choice lives in a cookie the page can read, never in the URL.
 */
export const LOCALES = ['pt-BR', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'pt-BR';

/**
 * Each language by its own name, whatever the current one.
 */
export const LOCALE_NAMES: Record<Locale, string> = {
  'pt-BR': 'Português (Brasil)',
  'en': 'English',
};

export const LOCALE_COOKIE = 'lacus-locale';

/**
 * 400 days in seconds: the longest life browsers accept for a cookie.
 */
export const LOCALE_MAX_AGE = 400 * 86_400;

/**
 * Locale given to `Intl`: dates and separators, never the currency or the time
 * zone.
 */
export const INTL_LOCALE: Record<Locale, string> = { 'pt-BR': 'pt-BR', 'en': 'en-US' };

/**
 * Anything other than the exact supported values becomes the default.
 */
export const parseLocale = (v: unknown): Locale =>
  LOCALES.find((locale) => locale === v) ?? DEFAULT_LOCALE;
