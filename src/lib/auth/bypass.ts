export const E2E_SUB = 'e2e-owner';
export const E2E_EMAIL = 'e2e@lacus.test';

/**
 * Login route for E2E tests: only with E2E_AUTH_BYPASS=1 and outside Vercel. In
 * a production build (PWA E2E, `next start`) it also requires
 * E2E_PROD_BUILD=1.
 */
export const isE2EBypassActive = (): boolean =>
  process.env.E2E_AUTH_BYPASS === '1'
  && (process.env.NODE_ENV !== 'production' || process.env.E2E_PROD_BUILD === '1')
  && process.env.VERCEL_ENV === undefined;
