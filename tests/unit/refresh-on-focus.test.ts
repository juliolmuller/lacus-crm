import { afterEach, describe, expect, it, vi } from 'vitest';

import { bindRefreshSignals, createRefreshGate } from '@/lib/refresh-on-focus';

function setup(minIntervalMs = 5000): {
  clock: { t: number };
  flags: { online: boolean; visible: boolean };
  gate: ReturnType<typeof createRefreshGate>;
  refresh: ReturnType<typeof vi.fn>;
} {
  const clock = { t: 100_000 };
  const flags = { online: true, visible: true };
  const refresh = vi.fn();
  const gate = createRefreshGate({
    isOnline: () => flags.online,
    isVisible: () => flags.visible,
    minIntervalMs,
    now: () => clock.t,
    refresh,
  });

  return { clock, flags, gate, refresh };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('createRefreshGate', () => {
  it('atualiza no sinal com a página visível e online', () => {
    const { gate, refresh } = setup();

    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('respeita o intervalo mínimo (5000 ms por padrão)', () => {
    const { clock, gate, refresh } = setup();

    gate.signal();
    gate.settle();
    clock.t += 4999;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(1);
    clock.t += 1;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('respeita um intervalo personalizado', () => {
    const { clock, gate, refresh } = setup(1000);

    gate.signal();
    gate.settle();
    clock.t += 1000;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('nunca sobrepõe: com um refresh em andamento, ignora até o settle', () => {
    const { clock, gate, refresh } = setup();

    gate.signal();
    clock.t += 60_000;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(1);
    gate.settle();
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('offline não atualiza; ao voltar, o próximo sinal atualiza', () => {
    const { flags, gate, refresh } = setup();

    flags.online = false;
    gate.signal();
    expect(refresh).not.toHaveBeenCalled();
    flags.online = true;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('ocupado adia e roda uma vez ao liberar, mesmo dentro do intervalo', () => {
    const { gate, refresh } = setup();

    gate.signal();
    gate.settle();
    gate.setBusy(true);
    gate.signal();
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(1);
    gate.setBusy(false);
    expect(refresh).toHaveBeenCalledTimes(2);
    gate.setBusy(false);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('liberar sem nada pendente não atualiza', () => {
    const { gate, refresh } = setup();

    gate.setBusy(true);
    gate.setBusy(false);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('liberado oculto ou offline não atualiza; o próximo sinal atualiza', () => {
    const { flags, gate, refresh } = setup();

    gate.setBusy(true);
    gate.signal();
    flags.visible = false;
    gate.setBusy(false);
    expect(refresh).not.toHaveBeenCalled();
    flags.visible = true;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('pendente com refresh em andamento roda no settle', () => {
    const { gate, refresh } = setup();

    gate.signal();
    gate.setBusy(true);
    gate.signal();
    gate.setBusy(false);
    expect(refresh).toHaveBeenCalledTimes(1);
    gate.settle();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('refresh que lança é silencioso e não trava o gate', () => {
    const { clock, gate, refresh } = setup();

    refresh.mockImplementationOnce(() => {
      throw new Error('falhou');
    });
    expect(() => gate.signal()).not.toThrow();
    clock.t += 5000;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('a trava se solta sozinha depois de 30 s', () => {
    vi.useFakeTimers();

    const { clock, gate, refresh } = setup();

    gate.signal();
    clock.t += 10_000;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(30_000);
    clock.t += 30_000;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('a trava de segurança roda o refresh adiado que estava esperando', () => {
    vi.useFakeTimers();

    const { gate, refresh } = setup();

    gate.signal();
    gate.setBusy(true);
    gate.signal();
    gate.setBusy(false);
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(30_000);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('settle sem refresh em andamento nem pendente não atualiza', () => {
    const { gate, refresh } = setup();

    gate.settle();
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('bindRefreshSignals', () => {
  it('focus e visibilitychange juntos atualizam uma vez', () => {
    const { gate, refresh } = setup();
    const win = new EventTarget();
    const doc = new EventTarget();

    bindRefreshSignals(gate, win, doc);
    doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('focus'));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('cada sinal sozinho dispara', () => {
    for (const kind of ['focus', 'visibilitychange'] as const) {
      const { gate, refresh } = setup();
      const win = new EventTarget();
      const doc = new EventTarget();

      bindRefreshSignals(gate, win, doc);
      (kind === 'focus' ? win : doc).dispatchEvent(new Event(kind));
      expect(refresh).toHaveBeenCalledTimes(1);
    }
  });

  it('visibilitychange com a página oculta não faz nada', () => {
    const { flags, gate, refresh } = setup();
    const doc = new EventTarget();

    flags.visible = false;
    bindRefreshSignals(gate, new EventTarget(), doc);
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(refresh).not.toHaveBeenCalled();
  });

  it('desligar para de escutar', () => {
    const { gate, refresh } = setup();
    const win = new EventTarget();
    const unbind = bindRefreshSignals(gate, win, new EventTarget());

    unbind();
    win.dispatchEvent(new Event('focus'));
    expect(refresh).not.toHaveBeenCalled();
  });
});
