// Service worker cache rules (SPEC 8). Pure functions so they can be tested outside the worker.

/**
 * Never enter the runtime cache, not even through a configuration mistake.
 */
const NEVER = [
  /^\/api\/auth(\/|$)/,
  /^\/api\/mcp/,
  /^\/api\/v1(\/|$)/,
  /^\/api\/jobs(\/|$)/,
  /^\/api\/google(\/|$)/,
  /^\/\.well-known(\/|$)/,
  /^\/_vercel(\/|$)/, // Vercel Web Analytics
];

export const SNAPSHOT_PATH = '/api/offline/snapshot';

interface Req {
  headers: { has(name: string): boolean };
  method: string;
  url: string;
}

export function neverCache(req: Req): boolean {
  const { pathname } = new URL(req.url);

  return (
    req.method !== 'GET'
    || req.headers.has('next-action') // Server Action
    || NEVER.some((re) => re.test(pathname))
  );
}

/**
 * The only runtime route with a cache is the snapshot; authenticated HTML and
 * RSC are left out.
 */
export const cacheableAtRuntime = (req: Req): boolean =>
  !neverCache(req) && new URL(req.url).pathname === SNAPSHOT_PATH;
