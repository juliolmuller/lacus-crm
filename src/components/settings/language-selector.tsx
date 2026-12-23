'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';

import { setLocaleAction } from '@/app/(app)/settings/actions';
import { useLocale, useMessages, useSetLocale } from '@/components/i18n/i18n-provider';
import { type Locale, LOCALE_NAMES, LOCALES } from '@/lib/i18n/config';
import { cn } from '@/lib/utils';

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
    if (pending || next === locale) return;

    const failed = (error: string): void => {
      setLocale(locale);
      toast.error(error);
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
    <div
      role="radiogroup"
      aria-label={m.settings.appearance.language}
      aria-busy={pending}
      className="inline-flex rounded-md border border-border-strong bg-surface-3 p-0.5"
    >
      {LOCALES.map((value) => (
        <button
          key={value}
          type="button"
          role="radio"
          lang={value}
          aria-checked={locale === value}
          onClick={() => choose(value)}
          className={cn(
            'flex min-h-11 items-center rounded-sm px-2.5 text-label transition-colors duration-(--duration-fast)',
            locale === value ? 'bg-primary text-primary-fg' : 'text-text-muted hover:text-text',
          )}
        >
          {LOCALE_NAMES[value]}
        </button>
      ))}
    </div>
  );
}
