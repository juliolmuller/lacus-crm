import { cookies } from 'next/headers';
import { cache } from 'react';
import 'server-only';

import { type Locale, LOCALE_COOKIE, parseLocale } from './config';
import { createFormat, type Format } from './format';
import { catalogs, type Messages } from './messages';

/**
 * Language of the current request, from the cookie (once per request).
 */
export const getLocale = cache(async (): Promise<Locale> =>
  parseLocale((await cookies()).get(LOCALE_COOKIE)?.value),
);

/**
 * Catalog of the current request (Server Components, Server Actions and the UI
 * route handlers). Client Components use `useMessages`.
 */
export const getMessages = async (): Promise<Messages> => catalogs[await getLocale()];

export const getFormat = async (): Promise<Format> => createFormat(await getLocale());
