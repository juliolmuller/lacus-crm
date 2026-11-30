import { describe, expect, it } from 'vitest';

import { placeMenu, type Rect } from '@/lib/menu-position';

const rect = (left: number, top: number, size = 32): Rect => ({
  left,
  top,
  right: left + size,
  bottom: top + size,
  width: size,
  height: size,
});
const view = { width: 800, height: 600 };

describe('placeMenu', () => {
  it('abre abaixo, alinhado pela borda direita', () => {
    expect(placeMenu(rect(400, 100), { width: 180, height: 200 }, view)).toEqual({
      left: 432 - 180,
      top: 136,
      side: 'bottom',
    });
  });

  it('vira para cima perto da borda inferior', () => {
    expect(placeMenu(rect(400, 560), { width: 180, height: 200 }, view)).toEqual({
      left: 252,
      top: 560 - 4 - 200,
      side: 'top',
    });
  });

  it('prende à direita em janela estreita', () => {
    const r = placeMenu(rect(340, 100), { width: 200, height: 100 }, { width: 360, height: 640 });

    expect(r.left).toBe(360 - 8 - 200);
  });

  it('prende à margem esquerda', () => {
    expect(placeMenu(rect(0, 100), { width: 200, height: 100 }, view).left).toBe(8);
  });

  it('alinha pelo início com align start', () => {
    expect(
      placeMenu(rect(400, 100), { width: 180, height: 100 }, view, { align: 'start' }).left,
    ).toBe(400);
  });

  it('limita a altura quando não cabe em nenhum lado', () => {
    const r = placeMenu(rect(400, 250), { width: 180, height: 900 }, view);

    expect(r.maxHeight).toBeDefined();
    expect(r.top).toBeGreaterThanOrEqual(8);
    expect(r.top + (r.maxHeight ?? 0)).toBeLessThanOrEqual(600 - 8);
  });
});
