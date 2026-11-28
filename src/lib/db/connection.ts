// Sem `server-only` e sem imports `@/`: scripts Bun, `drizzle.config.ts` e instrumentation importam este arquivo.
const ALIASED_SSL_MODE = /([?&]sslmode=)(?:prefer|require|verify-ca)(?=&|#|$)/gi;

/**
 * Torna explícito o modo TLS que o `pg@8` já aplica: `prefer`, `require` e
 * `verify-ca` viram `verify-full` (TLS com verificação de certificado e de
 * host). O comportamento é o mesmo de hoje, mas o `pg` deixa de imprimir o
 * `SECURITY WARNING` e o upgrade para o `pg@9` (que passa a tratar `require`
 * como libpq, sem verificar o certificado) não enfraquece a conexão.
 *
 * Só troca um `sslmode` que já existe na query string: URL sem `sslmode`
 * (Postgres local) e os modos `disable`, `allow`, `no-verify` e `verify-full`
 * ficam como estão. Não faz parse nem re-serialização (não recodifica senha nem
 * mexe em URLs com socket ou vários hosts), só olha depois do primeiro `?` (uma
 * senha com `?` precisa estar codificada numa URL válida), nunca lança e nunca
 * registra nada: entrada malformada volta idêntica e o `pg` segue dando o
 * próprio erro.
 */
export function withExplicitSslMode(url: string): string {
  const q = url.indexOf('?');

  if (q === -1) return url;

  return url.slice(0, q) + url.slice(q).replace(ALIASED_SSL_MODE, '$1verify-full');
}
