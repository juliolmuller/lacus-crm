// The dev server compiles each route on the 1st visit (slow on this disk); warming up before avoids timeouts in the tests.
export default async function warmup(): Promise<void> {
  const base = process.env.E2E_BASE_URL ?? 'http://localhost:3100';
  const login = await fetch(`${base}/api/e2e/login`, { redirect: 'manual' });
  const cookie = login.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  const nil = '00000000-0000-4000-8000-000000000000';
  for (const path of [
    '/login',
    '/',
    '/more',
    '/leads',
    `/leads?lead=${nil}`,
    `/leads/${nil}`,
    '/leads/import',
    '/api/leads/export',
    '/api/leads/import',
    '/design-system',
    '/funnel',
    `/funnel/${nil}`,
    '/settings',
    '/calendar',
    '/automation',
  ]) {
    await fetch(base + path, { headers: { cookie } });
  }
}
