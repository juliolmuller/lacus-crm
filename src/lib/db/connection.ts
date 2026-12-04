// No `server-only` and no `@/` imports: Bun scripts, `drizzle.config.ts` and instrumentation import this file.
const ALIASED_SSL_MODE = /([?&]sslmode=)(?:prefer|require|verify-ca)(?=&|#|$)/gi;
const LIBPQ_COMPAT = /[?&]uselibpqcompat=true(?=&|#|$)/i;

/**
 * Makes explicit the TLS mode that `pg@8` already applies: `prefer`, `require`
 * and `verify-ca` become `verify-full` (TLS with certificate and host
 * verification). The behavior is the same as today, but `pg` stops printing the
 * `SECURITY WARNING` and the upgrade to `pg@9` (which starts treating `require`
 * like libpq, without verifying the certificate) does not weaken the
 * connection.
 *
 * Only replaces a `sslmode` that already exists in the query string: a URL
 * without `sslmode` (local Postgres), the `disable`, `allow`, `no-verify` and
 * `verify-full` modes, and URLs with `uselibpqcompat=true` (an explicit opt-in
 * to libpq semantics, in which `pg` does not print the warning) stay as they
 * are. It does not parse or re-serialize (it does not re-encode the password or
 * touch URLs with a socket or several hosts), only looks after the first `?` (a
 * password with `?` must be encoded in a valid URL), never throws and never
 * logs anything: a malformed input comes back identical and `pg` goes on giving
 * its own error.
 */
export function withExplicitSslMode(url: string): string {
  const q = url.indexOf('?');

  if (q === -1) return url;

  const query = url.slice(q);

  if (LIBPQ_COMPAT.test(query)) return url;

  return url.slice(0, q) + query.replace(ALIASED_SSL_MODE, '$1verify-full');
}
