// Instance for E2E tests only (same secret and database, plus the testUtils plugin). Never imported in production.
import { betterAuth } from 'better-auth';
import { type LoginResult, testUtils } from 'better-auth/plugins';

import { authOptions } from './auth';
import { E2E_EMAIL, E2E_SUB } from './bypass';

async function setup() {
  const options = authOptions();
  // Without the OAuth allowlist: the test user is created directly in the database.
  const testAuth = betterAuth({
    ...options,
    user: { ...options.user, validateUserInfo: undefined },
    plugins: [...options.plugins, testUtils()],
  });
  const ctx = await testAuth.$context;
  let user = await ctx.internalAdapter.findUserByEmail(E2E_EMAIL).then((r) => r?.user);

  if (!user) {
    user = await ctx.test.saveUser(
      ctx.test.createUser({ email: E2E_EMAIL, name: 'E2E Owner', emailVerified: true }),
    );
    await ctx.internalAdapter.linkAccount({
      userId: user.id,
      providerId: 'vercel',
      accountId: E2E_SUB,
    });
  }

  return { ctx, userId: user.id };
}

// One setup per process: parallel test requests do not race to create the user.
let ready: ReturnType<typeof setup> | undefined;

export async function e2eLogin(): Promise<LoginResult> {
  const { ctx, userId } = await (ready ??= setup());

  return ctx.test.login({ userId });
}
