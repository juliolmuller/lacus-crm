import { cimd } from '@better-auth/cimd';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { mcp } from '@better-auth/mcp';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { jwt } from 'better-auth/plugins';

import { getDb, schema } from '@/lib/db';
import { getEnv } from '@/lib/env';

import { isOwner } from './allowlist';
import { mcpResources, SCOPES } from './mcp-resources';

const DAY = 60 * 60 * 24;

function buildOptions() {
  const env = getEnv();
  const dev = process.env.NODE_ENV !== 'production';
  const resources = mcpResources(env.BETTER_AUTH_URL);
  const previewOrigin = process.env.VERCEL_BRANCH_URL
    ? [`https://${process.env.VERCEL_BRANCH_URL}`]
    : [];

  return {
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.BETTER_AUTH_URL, ...previewOrigin],
    database: drizzleAdapter(getDb(), {
      provider: 'pg',
      schema: {
        auth_users: schema.auth_users,
        auth_sessions: schema.auth_sessions,
        auth_accounts: schema.auth_accounts,
        auth_verifications: schema.auth_verifications,
        // jwt and mcp plugins (MCP OAuth, PLAN D1): the adapter looks them up by model name
        jwks: schema.jwks,
        oauthClient: schema.oauthClient,
        oauthResource: schema.oauthResource,
        oauthClientResource: schema.oauthClientResource,
        oauthRefreshToken: schema.oauthRefreshToken,
        oauthAccessToken: schema.oauthAccessToken,
        oauthConsent: schema.oauthConsent,
        oauthClientAssertion: schema.oauthClientAssertion,
      },
    }),
    user: {
      modelName: 'auth_users',
      // Receives the provider's raw profile (with `sub`) on create-user, link-account and every sign-in.
      validateUserInfo: ({ user, source }) => {
        const sub =
          typeof source.oauth?.profile?.sub === 'string' ? source.oauth.profile.sub : undefined;
        const ok =
          source.oauth?.providerId === 'vercel'
          && isOwner(
            { sub, email: user.email, emailVerified: user.emailVerified },
            { sub: env.OWNER_VERCEL_USER_ID, email: env.OWNER_EMAIL },
          );

        if (ok) return;

        // In dev, shows the received sub to fill in OWNER_VERCEL_USER_ID.
        return {
          error: 'access_denied',
          errorDescription: dev
            ? `Acesso negado. sub recebido: ${sub ?? '(vazio)'}`
            : 'Acesso negado',
        };
      },
    },
    session: {
      modelName: 'auth_sessions',
      expiresIn: 30 * DAY,
      updateAge: DAY,
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    account: { modelName: 'auth_accounts' },
    verification: { modelName: 'auth_verifications' },
    socialProviders:
      env.VERCEL_CLIENT_ID && env.VERCEL_CLIENT_SECRET
        ? {
            vercel: {
              clientId: env.VERCEL_CLIENT_ID,
              clientSecret: env.VERCEL_CLIENT_SECRET,
              scope: ['openid', 'email', 'profile'],
            },
          }
        : {},
    advanced: { database: { generateId: 'uuid' } },
    // The session's `/token` stays closed: only the provider's `/oauth2/token` issues tokens for MCP.
    disabledPaths: ['/token'],
    plugins: [
      nextCookies(),
      jwt({ disableSettingJwtHeader: true }),
      mcp({
        loginPage: '/login',
        consentPage: '/consent',
        resource: resources.main,
        resources: [resources.prospecting],
        // CIMD does not ask for resources: without this the client (claude.ai) is only bound to the principal and the
        // prospecting connector fails with `invalid_target`. The plugin already adds the principal.
        clientRegistrationDefaultResources: [resources.prospecting],
        scopes: [...SCOPES, 'offline_access'],
        accessTokenExpiresIn: 900, // revoking a connector takes effect within 15 min (the JWT is verified without hitting the database)
        // DCR is off: claude.ai and Claude Code use CIMD (Anthropic docs).
      }),
      cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }),
    ],
  } satisfies BetterAuthOptions;
}

export const authOptions = buildOptions;

const globalForAuth = globalThis as unknown as { __auth?: ReturnType<typeof create> };
const create = () => betterAuth(buildOptions());

/**
 * Lazy singleton: avoids validating env/opening a pool during imports at build
 * time.
 */
export const getAuth = () => (globalForAuth.__auth ??= create());
