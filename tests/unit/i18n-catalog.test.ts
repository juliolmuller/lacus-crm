import { type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { catalogs } from '@/lib/i18n/messages';

vi.mock('server-only', () => ({}));

const { about } = await import('@/lib/i18n/content/about');
const { privacy } = await import('@/lib/i18n/content/privacy');
const { terms } = await import('@/lib/i18n/content/terms');

type Fn = (...args: unknown[]) => unknown;
type Node = { [k: string]: Node } | Fn | string;

const walk = (node: Node, path = ''): Array<[string, Exclude<Node, object>]> =>
  typeof node === 'object'
    ? Object.entries(node).flatMap(([k, v]) => walk(v, path ? `${path}.${k}` : k))
    : [[path, node as Exclude<Node, object>]];

const pt = new Map(walk(catalogs['pt-BR'] as unknown as Node));
const en = new Map(walk(catalogs.en as unknown as Node));

// endonym, proper names and stored data quoted in a sentence
const ALLOWED = /São Paulo|Português|Júlio|Müller|Sim\/Não|“Preparar diagnóstico”/g;
const DIACRITICS = /[ãõçáéíóúâêôà]/i;

const call = (message: unknown, n: number): unknown => {
  const fn = message as Fn;
  const args = Array.from({ length: fn.length }, () => n);

  // a parameter is a number or a text: numbers first, then texts
  try {
    return fn(...args);
  } catch {
    return fn(...args.map(String));
  }
};
const textOf = (out: unknown): string =>
  typeof out === 'string' ? out : renderToStaticMarkup(out as ReactElement);
// what is on the screen: an empty fragment or an element with no text is nothing
const visible = (out: unknown): string =>
  textOf(out)
    .replace(/<[^>]*>/g, '')
    .trim();

describe('catalogs', () => {
  it('have the same keys', () => {
    expect([...en.keys()].sort()).toEqual([...pt.keys()].sort());
  });

  it('have the same kind of value, and functions take the same number of arguments', () => {
    for (const [k, v] of pt) {
      const other = en.get(k);

      expect(typeof other, k).toBe(typeof v);

      if (typeof v === 'function')
        expect((other as unknown as Fn).length, k).toBe((v as unknown as Fn).length);
    }
  });

  it.each([
    ['pt-BR', pt],
    ['en', en],
  ])('%s has no empty message', (_name, map) => {
    for (const [k, v] of map) {
      if (typeof v === 'string') expect(v.trim(), k).not.toBe('');
      else
        // 1 and 2 cover the singular and the plural
        for (const n of [1, 2]) expect(visible(call(v, n)), k).not.toBe('');
    }
  });

  it('English text carries no Portuguese diacritics', () => {
    for (const [k, v] of en)
      for (const text of typeof v === 'string' ? [v] : [1, 2].map((n) => textOf(call(v, n))))
        expect(text.replaceAll(ALLOWED, ''), k).not.toMatch(DIACRITICS);
  });

  it('writes counts in the format of the language', () => {
    expect(catalogs['pt-BR'].dashboard.kpis.openHint('R$ 5,00', 1)).toMatch(/1 negociação$/);
    expect(catalogs['pt-BR'].leadImport.created(1500)).toBe('Criar: 1.500');
    expect(catalogs.en.leadImport.created(1500)).toBe('Create: 1,500');
    expect(catalogs['pt-BR'].settings.score.recalculated(1)).toBe('1 lead recalculado');
    expect(catalogs['pt-BR'].settings.score.recalculated(1500)).toBe('1.500 leads recalculados');
    expect(catalogs['pt-BR'].nav.google.unsynced(1500)).toMatch(/^1\.500 lembretes/);
    expect(catalogs.en.nav.google.unsynced(1500)).toMatch(/^1,500 reminders/);
    expect(catalogs['pt-BR'].funnel.card.daysInStage(1000)).toBe('1.000 dias na etapa');
    expect(catalogs.en.funnel.card.daysInStage(1000)).toBe('1,000 days in this stage');
    expect(catalogs['pt-BR'].settings.followups.offset(1500)).toBe('+1.500 d.u.');
    expect(catalogs['pt-BR'].settings.followups.offset(-1500)).toBe('1.500 d.u. antes da data');
    expect(catalogs.en.settings.followups.offset(1500)).toBe('+1,500 business days');
    expect(catalogs.en.settings.followups.offset(-1)).toBe('1 business day before the date');
    expect(catalogs['pt-BR'].funnel.snooze.done('HOJE', 1500)).toMatch(/1\.500 lembretes movidos/);
    expect(catalogs.en.funnel.snooze.done('TODAY', 1500)).toMatch(/1,500 reminders moved/);
    expect(textOf(catalogs['pt-BR'].dashboard.prospecting.requestsToday('1.250', 1500))).toBe(
      '1.250 / 1.500 requisições hoje',
    );
    expect(textOf(catalogs.en.dashboard.prospecting.requestsToday('1,250', 1500))).toBe(
      '1,250 / 1,500 requests today',
    );
  });
});

describe('long public pages', () => {
  const facts = { email: 'contato@example.com', responsible: 'Fulano', updatedAt: 'HOJE' };
  const tags = (html: string): string[] => html.match(/<\/?[a-z][a-z0-9]*/g) ?? [];

  it.each([
    ['about', about],
    ['privacy', privacy],
    ['terms', terms],
  ])('%s has the same structure and links in both languages', (_name, page) => {
    const pt = renderToStaticMarkup(page['pt-BR'].body(facts));
    const en = renderToStaticMarkup(page.en.body(facts));
    const count = (html: string, tag: string): number => tags(html).filter((t) => t === tag).length;
    const links = (html: string): string[] => (html.match(/href="[^"]*"/g) ?? []).sort();

    for (const tag of ['<h1', '<h2', '<p', '<ul', '<li'])
      expect(count(en, tag), tag).toBe(count(pt, tag));
    expect(links(en)).toEqual(links(pt));
    expect(en.includes('HOJE')).toBe(pt.includes('HOJE'));
    expect(en.replaceAll(ALLOWED, '')).not.toMatch(DIACRITICS);
    expect(page.en.title).not.toBe(page['pt-BR'].title);
    expect(page.en.description).not.toBe(page['pt-BR'].description);
  });
});
