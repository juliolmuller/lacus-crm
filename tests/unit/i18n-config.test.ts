import { describe, expect, it } from 'vitest';

import { DEFAULT_LOCALE, INTL_LOCALE, parseLocale } from '@/lib/i18n/config';

describe('parseLocale', () => {
  it.each([undefined, null, '', 'EN', 'en-US', 'pt', 'pt-BR,en', ' en', 'xx', 1, {}])(
    'falls back to pt-BR for %j',
    (v) => {
      expect(parseLocale(v)).toBe('pt-BR');
    },
  );

  it('accepts exactly the two supported values', () => {
    expect(parseLocale('en')).toBe('en');
    expect(parseLocale('pt-BR')).toBe('pt-BR');
  });

  it('defaults to pt-BR and formats English with en-US', () => {
    expect(DEFAULT_LOCALE).toBe('pt-BR');
    expect(INTL_LOCALE).toEqual({ 'pt-BR': 'pt-BR', 'en': 'en-US' });
  });
});
