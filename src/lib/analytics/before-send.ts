import { type BeforeSendEvent } from '@vercel/analytics';

/**
 * Únicas páginas cujas visitas vão para o Vercel Web Analytics. Espelham as
 * páginas públicas de `src/proxy.ts`; `/consent` e `/~offline` ficam de fora de
 * propósito. É uma allowlist: qualquer outro caminho é descartado, então o id
 * de um lead nunca sai do app (docs/DECISIONS.md, "Vercel Web Analytics").
 */
export const TRACKED_PATHS = ['/login', '/sobre', '/privacidade', '/termos'] as const;

/**
 * Reescreve o evento para `origem + caminho` (sem query string nem hash) ou o
 * descarta (`null`). Só `pageview` de páginas públicas passa.
 */
export function redactAnalyticsEvent(event: BeforeSendEvent): BeforeSendEvent | null {
  if (event.type !== 'pageview') return null;

  let url: URL;

  try {
    url = new URL(event.url);
  } catch {
    return null;
  }

  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;

  if (!(TRACKED_PATHS as readonly string[]).includes(path)) return null;

  return { ...event, url: `${url.origin}${path}` };
}

/**
 * O componente só é renderizado em produção na Vercel (preview e dev ficam de
 * fora).
 */
export function analyticsEnabled(env: Readonly<Record<string, string | undefined>>): boolean {
  return env.VERCEL_ENV === 'production';
}
