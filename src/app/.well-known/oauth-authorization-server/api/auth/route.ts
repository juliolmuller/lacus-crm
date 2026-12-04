import { oauthProviderAuthServerMetadata } from '@better-auth/oauth-provider';

import { getAuth } from '@/lib/auth/auth';

export const dynamic = 'force-dynamic';

// RFC 8414: the issuer is `<url>/api/auth`, so the metadata lives outside the Better Auth prefix.
export const GET = (req: Request): Promise<Response> =>
  oauthProviderAuthServerMetadata(getAuth() as never, {
    headers: { 'Access-Control-Allow-Origin': '*' },
  })(req);
