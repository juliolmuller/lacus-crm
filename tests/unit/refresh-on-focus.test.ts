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
  it('refreshes on the signal with the page visible and online', () => {
    const { gate, refresh } = setup();

    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('respects the minimum interval (5000 ms by default)', () => {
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

  it('respects a custom interval', () => {
    const { clock, gate, refresh } = setup(1000);

    gate.signal();
    gate.settle();
    clock.t += 1000;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('never overlaps: with a refresh in progress, it ignores until settle', () => {
    const { clock, gate, refresh } = setup();

    gate.signal();
    clock.t += 60_000;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(1);
    gate.settle();
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('offline does not refresh; when back, the next signal refreshes', () => {
    const { flags, gate, refresh } = setup();

    flags.online = false;
    gate.signal();
    expect(refresh).not.toHaveBeenCalled();
    flags.online = true;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('busy defers and runs once on release, even within the interval', () => {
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

  it('releasing with nothing pending does not refresh', () => {
    const { gate, refresh } = setup();

    gate.setBusy(true);
    gate.setBusy(false);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('released hidden or offline does not refresh; the next signal refreshes', () => {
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

  it('pending with a refresh in progress runs on settle', () => {
    const { gate, refresh } = setup();

    gate.signal();
    gate.setBusy(true);
    gate.signal();
    gate.setBusy(false);
    expect(refresh).toHaveBeenCalledTimes(1);
    gate.settle();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('a refresh that throws is silent and does not lock the gate', () => {
    const { clock, gate, refresh } = setup();

    refresh.mockImplementationOnce(() => {
      throw new Error('falhou');
    });
    expect(() => gate.signal()).not.toThrow();
    clock.t += 5000;
    gate.signal();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('the lock releases itself after 30 s', () => {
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

  it('the safety lock runs the deferred refresh that was waiting', () => {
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

  it('settle with no refresh in progress nor pending does not refresh', () => {
    const { gate, refresh } = setup();

    gate.settle();
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('bindRefreshSignals', () => {
  it('focus and visibilitychange together refresh once', () => {
    const { gate, refresh } = setup();
    const win = new EventTarget();
    const doc = new EventTarget();

    bindRefreshSignals(gate, win, doc);
    doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('focus'));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('each signal alone fires', () => {
    for (const kind of ['focus', 'visibilitychange'] as const) {
      const { gate, refresh } = setup();
      const win = new EventTarget();
      const doc = new EventTarget();

      bindRefreshSignals(gate, win, doc);
      (kind === 'focus' ? win : doc).dispatchEvent(new Event(kind));
      expect(refresh).toHaveBeenCalledTimes(1);
    }
  });

  it('visibilitychange with the page hidden does nothing', () => {
    const { flags, gate, refresh } = setup();
    const doc = new EventTarget();

    flags.visible = false;
    bindRefreshSignals(gate, new EventTarget(), doc);
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(refresh).not.toHaveBeenCalled();
  });

  it('turning off stops listening', () => {
    const { gate, refresh } = setup();
    const win = new EventTarget();
    const unbind = bindRefreshSignals(gate, win, new EventTarget());

    unbind();
    win.dispatchEvent(new Event('focus'));
    expect(refresh).not.toHaveBeenCalled();
  });
});
