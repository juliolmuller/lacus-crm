import { withSerwist } from '@serwist/turbopack';
import { type NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['pg'],
  async headers() {
    // CSP (with nonce) is set in proxy.ts; the other headers live here.
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // origin only, even for same-site navigations: Web Analytics reads `document.referrer`, and the URL of an internal screen (`/leads/<id>?q=…`) must not leak
          { key: 'Referrer-Policy', value: 'strict-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=()',
          },
        ],
      },
    ];
  },
};

export default withSerwist(nextConfig);
