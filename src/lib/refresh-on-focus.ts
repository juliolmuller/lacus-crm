export interface RefreshGateOptions {
  isOnline: () => boolean;
  isVisible: () => boolean;
  minIntervalMs: number;
  now: () => number;
  refresh: () => void;
  /**
   * Maximum time of a refresh in progress before the lock releases itself.
   */
  safetyMs?: number;
}

export interface RefreshGate {
  /**
   * Takes (or releases) the gate: busy postpones the refresh until it is free.
   */
  setBusy: (busy: boolean) => void;
  /**
   * The refresh in progress finished.
   */
  settle: () => void;
  /**
   * Focus or visibility changed.
   */
  signal: () => void;
}

/**
 * Rules of "refresh when returning to the tab", without React: only acts with
 * the page visible and online; at most one refresh every `minIntervalMs`; never
 * two at the same time; if busy, postpones and runs once when released (without
 * respecting the interval). Errors are silent.
 */
export function createRefreshGate(o: RefreshGateOptions): RefreshGate {
  const safetyMs = o.safetyMs ?? 30_000;
  let busy = false;
  let pending = false;
  let inFlight = false;
  let last = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const canRun = (): boolean => o.isVisible() && o.isOnline();

  const release = (): void => {
    inFlight = false;
    clearTimeout(timer);
  };

  const run = (): void => {
    inFlight = true;
    last = o.now();
    pending = false;
    clearTimeout(timer);
    timer = setTimeout(() => settle(), safetyMs);

    try {
      o.refresh();
    } catch {
      release();
    }
  };

  const runPending = (): void => {
    if (pending && !busy && !inFlight && canRun()) run();
  };

  function settle(): void {
    release();
    runPending();
  }

  return {
    setBusy(b): void {
      busy = b;

      if (!b) runPending();
    },
    settle,
    signal(): void {
      if (!canRun()) return;

      if (busy) {
        pending = true;

        return;
      }

      if (inFlight || o.now() - last < o.minIntervalMs) return;

      run();
    },
  };
}

/**
 * Wires `focus` (window) and `visibilitychange` (document) to the gate; returns
 * the desligar.
 */
export function bindRefreshSignals(
  gate: RefreshGate,
  win: EventTarget,
  doc: EventTarget,
): () => void {
  const onSignal = (): void => gate.signal();

  win.addEventListener('focus', onSignal);
  doc.addEventListener('visibilitychange', onSignal);

  return () => {
    win.removeEventListener('focus', onSignal);
    doc.removeEventListener('visibilitychange', onSignal);
  };
}
