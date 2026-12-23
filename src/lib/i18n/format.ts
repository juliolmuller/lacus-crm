import { INTL_LOCALE, type Locale } from './config';

const TZ = 'America/Sao_Paulo';

type Money = null | number | string | undefined;

export interface Format {
  /**
   * "19/11/2026" in São Paulo.
   */
  date: (d: Date) => string;
  /**
   * "19/11/2026, 14:30" in São Paulo.
   */
  dateTime: (d: Date) => string;
  /**
   * "19/11 14:30" in São Paulo.
   */
  dateTimeShort: (d: Date) => string;
  /**
   * Calendar day "YYYY-MM-DD" as "19/11/2026" (no time zone involved).
   */
  day: (ymd: string) => string;
  /**
   * Calendar day "YYYY-MM-DD" in words: "19 de novembro de 2026".
   */
  dayLong: (ymd: string) => string;
  /**
   * Calendar day "YYYY-MM-DD" as "19/11".
   */
  dayMonth: (ymd: string) => string;
  /**
   * Always in BRL; null/empty becomes "—".
   */
  money: (v: Money) => string;
  number: (v: number, opts?: Intl.NumberFormatOptions) => string;
  /**
   * 0.6667 becomes "67%"; null (zero denominator) becomes "—".
   */
  percent: (rate: null | number) => string;
  /**
   * One decimal place, always shown (Maps rating, score points).
   */
  rating: (v: number | string) => string;
  /**
   * "há 5 minutos", "ontem", "em 3 horas".
   */
  relative: (d: Date, now: Date) => string;
  /**
   * Resume date "YYYY-MM-DD" without the year when it is the year of `today`.
   */
  resumeDate: (ymd: string, today: string) => string;
  /**
   * "14:30" in São Paulo.
   */
  time: (d: Date) => string;
  /**
   * Calendar day "YYYY-MM-DD" with its weekday: "qui., 19/11/2026".
   */
  weekday: (ymd: string) => string;
}

// ICU versions disagree about the space before AM/PM: a plain one keeps server and browser equal
const plainSpaces = (s: string): string => s.replaceAll('\u202F', ' ');

/**
 * Noon UTC of a calendar day: formatted in UTC, it never drifts to another day.
 */
const utcNoon = (ymd: string): Date => {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];

  return new Date(Date.UTC(y, m - 1, d, 12));
};

/**
 * Every display format of the interface, in one language. The currency is
 * always BRL and the time zone is always São Paulo; only the writing follows
 * the locale.
 */
function buildFormat(locale: Locale): Format {
  const intl = INTL_LOCALE[locale];
  const dates = (opts: Intl.DateTimeFormatOptions): ((d: Date) => string) => {
    const f = new Intl.DateTimeFormat(intl, { timeZone: TZ, ...opts });

    return (d) => plainSpaces(f.format(d));
  };
  const dayMonthOpts = { day: '2-digit', month: '2-digit' } as const;
  const dayOpts = { ...dayMonthOpts, year: 'numeric' } as const;
  const timeOpts = { hour: 'numeric', minute: '2-digit' } as const;
  const date = dates(dayOpts);
  const time = dates(locale === 'pt-BR' ? { ...timeOpts, hour: '2-digit' } : timeOpts);
  const dayMonthAt = dates(dayMonthOpts);
  const day = dates({ ...dayOpts, timeZone: 'UTC' });
  const dayLong = dates({ dateStyle: 'long', timeZone: 'UTC' });
  const dayMonth = dates({ ...dayMonthOpts, timeZone: 'UTC' });
  const weekday = dates({ ...dayOpts, weekday: 'short', timeZone: 'UTC' });
  const currency = new Intl.NumberFormat(intl, { style: 'currency', currency: 'BRL' });
  const rel = new Intl.RelativeTimeFormat(intl, { numeric: 'auto' });

  return {
    date,
    time,
    dateTime: (d) => `${date(d)}, ${time(d)}`,
    dateTimeShort: (d) => `${dayMonthAt(d)} ${time(d)}`,
    day: (ymd) => day(utcNoon(ymd)),
    dayMonth: (ymd) => dayMonth(utcNoon(ymd)),
    dayLong: (ymd) => dayLong(utcNoon(ymd)),
    weekday: (ymd) => weekday(utcNoon(ymd)),
    resumeDate: (ymd, today) =>
      (ymd.slice(0, 4) === today.slice(0, 4) ? dayMonth : day)(utcNoon(ymd)),
    number: (v, opts) => v.toLocaleString(intl, opts),
    rating: (v) =>
      Number(v).toLocaleString(intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    money: (v) => (v === null || v === undefined || v === '' ? '—' : currency.format(Number(v))),
    percent: (rate) => (rate === null ? '—' : `${Math.round(rate * 100)}%`),
    relative: (d, now): string => {
      const minutes = Math.round((d.getTime() - now.getTime()) / 60_000);

      if (Math.abs(minutes) < 60) return rel.format(minutes, 'minute');

      const hours = Math.round(minutes / 60);

      return Math.abs(hours) < 24
        ? rel.format(hours, 'hour')
        : rel.format(Math.round(hours / 24), 'day');
    },
  };
}

const cache = new Map<Locale, Format>();

/**
 * Formatter of the language (built once per locale: `Intl` objects are costly).
 */
export function createFormat(locale: Locale): Format {
  let f = cache.get(locale);

  if (!f) {
    f = buildFormat(locale);
    cache.set(locale, f);
  }

  return f;
}
