import { oauthProviderClient } from '@better-auth/oauth-provider/client';
import { createAuthClient } from 'better-auth/react';

// oauthProviderClient: carries the MCP (OAuth) authorization request through login and consent.
export const authClient = createAuthClient({ plugins: [oauthProviderClient()] });
