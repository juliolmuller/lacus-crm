export interface RefreshGateOptions {
  isOnline: () => boolean;
  isVisible: () => boolean;
  minIntervalMs: number;
  now: () => number;
  refresh: () => void;
  /**
   * Tempo máximo de um refresh em andamento antes de a trava se soltar sozinha.
   */
  safetyMs?: number;
}

export interface RefreshGate {
  /**
   * Ocupa (ou libera) o gate: ocupado adia o refresh até ficar livre.
   */
  setBusy: (busy: boolean) => void;
  /**
   * O refresh em andamento terminou.
   */
  settle: () => void;
  /**
   * Foco ou visibilidade mudou.
   */
  signal: () => void;
}

/**
 * Regras do "atualizar ao voltar para a aba", sem React: só age com a página
 * visível e online; no máximo um refresh a cada `minIntervalMs`; nunca dois ao
 * mesmo tempo; se estiver ocupado, adia e roda uma vez quando liberar (sem
 * respeitar o intervalo). Erros são silenciosos.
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
 * Liga `focus` (janela) e `visibilitychange` (documento) ao gate; devolve o
 * desligar.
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
