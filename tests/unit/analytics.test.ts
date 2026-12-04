import { describe, expect, it } from 'vitest';

import { analyticsEnabled, redactAnalyticsEvent, TRACKED_PATHS } from '@/lib/analytics/before-send';

const LEAD_ID = '0193a7b2-4c1e-7a3b-9d52-3f6e8a1b2c4d';
const origin = 'https://crm.test';
const pageview = (path: string): { type: 'pageview'; url: string } => ({
  type: 'pageview',
  url: `${origin}${path}`,
});

const dropped = [
  '/',
  '/leads',
  `/leads/${LEAD_ID}`,
  '/leads?q=Padaria%20X',
  '/funnel',
  '/reminders',
  '/queue',
  '/settings',
  '/more',
  '/design-system',
  '/consent',
  '/~offline',
  '/leads/import',
  '/about/x',
  // the old Portuguese paths are gone and must stay untracked
  '/sobre',
  '/privacidade',
  '/termos',
  '/loginx',
];

describe('redactAnalyticsEvent', () => {
  it('remove query string e hash da página de login', () => {
    expect(redactAnalyticsEvent(pageview('/login?next=%2Fleads%2Fabc&error=x#h'))).toEqual({
      type: 'pageview',
      url: `${origin}/login`,
    });
  });

  it.each(TRACKED_PATHS)('mantém %s, com ou sem barra final e query string', (path) => {
    const expected = { type: 'pageview', url: `${origin}${path}` };

    expect(redactAnalyticsEvent(pageview(path))).toEqual(expected);
    expect(redactAnalyticsEvent(pageview(`${path}/`))).toEqual(expected);
    expect(redactAnalyticsEvent(pageview(`${path}?utm_source=x#topo`))).toEqual(expected);
  });

  it.each(dropped)('descarta %s', (path) => {
    expect(redactAnalyticsEvent(pageview(path))).toBeNull();
  });

  it('nunca emite query string, hash nem id de lead', () => {
    const cases = [
      ...dropped,
      ...TRACKED_PATHS.flatMap((p) => [p, `${p}/`, `${p}?id=${LEAD_ID}#${LEAD_ID}`]),
      `/login?next=${encodeURIComponent(`/leads/${LEAD_ID}`)}`,
    ];

    for (const path of cases) {
      const result = redactAnalyticsEvent(pageview(path));

      if (result === null) continue;

      expect(result.url).not.toContain('?');
      expect(result.url).not.toContain('#');
      expect(result.url).not.toContain(LEAD_ID);
      expect(result.url).not.toContain('/leads');
    }
  });

  it('descarta eventos que não são pageview', () => {
    expect(redactAnalyticsEvent({ type: 'event', url: `${origin}/login` })).toBeNull();
  });

  it('descarta URL inválida', () => {
    expect(redactAnalyticsEvent({ type: 'pageview', url: 'not a url' })).toBeNull();
  });
});

describe('analyticsEnabled', () => {
  it('só em production', () => {
    expect(analyticsEnabled({ VERCEL_ENV: 'production' })).toBe(true);
    expect(analyticsEnabled({ VERCEL_ENV: 'preview' })).toBe(false);
    expect(analyticsEnabled({ VERCEL_ENV: 'development' })).toBe(false);
    expect(analyticsEnabled({})).toBe(false);
  });
});
