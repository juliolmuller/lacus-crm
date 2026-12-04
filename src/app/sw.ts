import {
  NetworkFirst,
  NetworkOnly,
  type PrecacheEntry,
  Serwist,
  type SerwistGlobalConfig,
} from 'serwist';

import { cacheableAtRuntime, neverCache } from '../lib/pwa/cache-rules';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: Array<PrecacheEntry | string> | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

const SNAPSHOT_CACHE = 'offline-snapshot';

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // no skipWaiting: the "Nova versão disponível" toast sends SKIP_WAITING when the user accepts
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    {
      matcher: ({ request }): boolean => cacheableAtRuntime(request),
      handler: new NetworkFirst({ cacheName: SNAPSHOT_CACHE, networkTimeoutSeconds: 3 }),
      method: 'GET',
    },
    // Navigation goes straight to the network (authenticated HTML is never stored); without a network it falls back to /~offline.
    {
      matcher: ({ request }): boolean => request.mode === 'navigate' && !neverCache(request),
      handler: new NetworkOnly(),
      method: 'GET',
    },
  ],
  fallbacks: {
    entries: [
      { url: '/~offline', matcher: ({ request }): boolean => request.destination === 'document' },
    ],
  },
});

serwist.addEventListeners();

// Logout: clears the runtime caches (the snapshot has user data); the precache stays.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'CLEAR_CACHES') return;

  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => !n.includes('precache')).map((n) => caches.delete(n))),
      ),
  );
});
