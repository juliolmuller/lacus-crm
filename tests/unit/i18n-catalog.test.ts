import { isValidElement } from 'react';
import { describe, expect, it } from 'vitest';

import { catalogs } from '@/lib/i18n/messages';

type Fn = (...args: unknown[]) => unknown;
type Node = { [k: string]: Node } | Fn | string;

const walk = (node: Node, path = ''): Array<[string, Exclude<Node, object>]> =>
  typeof node === 'object'
    ? Object.entries(node).flatMap(([k, v]) => walk(v, path ? `${path}.${k}` : k))
    : [[path, node as Exclude<Node, object>]];

const pt = new Map(walk(catalogs['pt-BR'] as unknown as Node));
const en = new Map(walk(catalogs.en as unknown as Node));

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
        for (const n of [1, 2]) {
          const fn = v as unknown as Fn;
          const args = Array.from({ length: fn.length }, () => n);
          let out: unknown;

          // a parameter is a number or a text: numbers first, then texts
          try {
            out = fn(...args);
          } catch {
            out = fn(...args.map(String));
          }

          expect((typeof out === 'string' && out.trim() !== '') || isValidElement(out), k).toBe(
            true,
          );
        }
    }
  });

  it('English text carries no Portuguese diacritics', () => {
    // endonym, proper names and the name of the Google calendar (stored data)
    const allowed = /São Paulo|Português|Júlio|Ganho|Perdido/g;

    for (const [k, v] of en)
      if (typeof v === 'string')
        expect(v.replaceAll(allowed, ''), k).not.toMatch(/[ãõçáéíóúâêôà]/i);
  });
});
