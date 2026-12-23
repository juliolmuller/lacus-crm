const TZ = 'America/Sao_Paulo';

/**
 * Current year in the America/Sao_Paulo time zone.
 */
export const currentYear = (now = new Date()): number =>
  Number(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric' }).format(now));
