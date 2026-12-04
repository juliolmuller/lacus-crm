import { createSerwistRoute } from '@serwist/turbopack';

// The route is static: it runs at build time, so the UUID changes on every deploy and renews the precached /~offline.
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    additionalPrecacheEntries: [{ url: '/~offline', revision: crypto.randomUUID() }],
    swSrc: 'src/app/sw.ts',
    useNativeEsbuild: true,
  },
);
