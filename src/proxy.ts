import { getSessionCookie } from 'better-auth/cookies';
import { type NextRequest, NextResponse } from 'next/server';

// Routes that do not require a session cookie (SPEC 5.3). Each handler does its own check.
const PUBLIC = [
  /^\/login(\/|$)/,
  /^\/(about|privacy|terms)$/, // public pages required by the Google OAuth consent screen
  /^\/api\/auth(\/|$)/,
  /^\/api\/mcp(\/|$)/,
  /^\/api\/v1(\/|$)/,
  /^\/api\/jobs(\/|$)/,
  /^\/api\/google\/callback$/,
  /^\/api\/e2e\/login$/, // responds 404 outside E2E mode
  /^\/~offline$/,
  /^\/serwist(\/|$)/,
  /^\/manifest\.webmanifest$/,
  /^\/\.well-known(\/|$)/,
];

function csp(nonce: string): string {
  const dev = process.env.NODE_ENV !== 'production';

  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // Inline styles (style attributes, Tailwind, sonner) do not accept a nonce; scripts stay protected.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    `connect-src 'self'${dev ? ' ws: wss:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

export function proxy(request: NextRequest): NextResponse<unknown> {
  const { pathname } = request.nextUrl;

  // Optimistic check: only the existence of the cookie. The real validation is the DAL (`requireOwner`).
  if (!PUBLIC.some((re) => re.test(pathname)) && !getSessionCookie(request)) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const policy = csp(nonce);
  const headers = new Headers(request.headers);

  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', policy);

  const response = NextResponse.next({ request: { headers } });

  response.headers.set('Content-Security-Policy', policy);

  return response;
}

export const config = {
  // Outside: static assets, brand icons, the service worker and Vercel Web Analytics (`/_vercel/*`).
  matcher: [
    {
      source: '/((?!_next/static|_next/image|_vercel/|brand/|favicon.ico|sw.js|robots.txt).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
