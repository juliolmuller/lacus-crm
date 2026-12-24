import { describe, expect, it } from 'vitest';

import { matchActions } from '@/components/layout/palette-actions-list';
import { catalogs } from '@/lib/i18n/messages';

const hrefs = (text: string, nav = catalogs['pt-BR'].nav): string[] =>
  matchActions(text, nav).map((a) => a.href);

describe('matchActions', () => {
  it('lists every action, in order, for an empty search', () => {
    expect(hrefs('')).toEqual(['/leads?novo=1', '/funnel', '/leads', '/calendar', '/automation']);
  });

  it('matches the label, ignoring case and accents', () => {
    expect(hrefs('calendario')).toEqual(['/calendar']);
    expect(hrefs('AUTOMAÇÃO')).toEqual(['/automation']);
  });

  it('keeps the old names working through keywords', () => {
    expect(hrefs('fila')).toEqual(['/automation']);
    expect(hrefs('lembretes de hoje')).toEqual(['/calendar']);
    expect(hrefs('prospeccao')).toEqual(['/automation']);
  });

  it('matches the English names and keywords in English', () => {
    const { nav } = catalogs.en;

    expect(hrefs('pipeline', nav)).toEqual(['/funnel']);
    expect(hrefs('queue', nav)).toEqual(['/automation']);
    expect(hrefs('new lead', nav)).toEqual(['/leads?novo=1']);
    expect(hrefs('funil', nav)).toEqual([]);
  });

  it('returns nothing for text that matches no label or keyword', () => {
    expect(hrefs('zzz')).toEqual([]);
  });
});
