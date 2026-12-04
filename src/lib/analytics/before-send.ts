import { type BeforeSendEvent } from '@vercel/analytics';

/**
 * Only pages whose visits go to Vercel Web Analytics. They mirror the public
 * pages of `src/proxy.ts`; `/consent` and `/~offline` are left out on purpose.
 * It is an allowlist: any other path is dropped, so a lead's id never leaves
 * the app (docs/DECISIONS.md, "Vercel Web Analytics").
 */
export const TRACKED_PATHS = ['/login', '/about', '/privacy', '/terms'] as const;

/**
 * Rewrites the event to `origin + path` (no query string or hash) or drops it
 * (`null`). Only a `pageview` of public pages passes.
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
 * The component is only rendered in production on Vercel (preview and dev are
 * left fora).
 */
export function analyticsEnabled(env: Readonly<Record<string, string | undefined>>): boolean {
  return env.VERCEL_ENV === 'production';
}
