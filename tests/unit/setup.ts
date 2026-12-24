import { vi } from 'vitest';

// Server Actions read the language cookie; outside a request there is none (default pt-BR).
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
  headers: () => Promise.resolve(new Headers()),
}));
