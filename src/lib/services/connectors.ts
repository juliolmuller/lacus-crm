import { desc, eq, sql } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';

const { oauthConsent, oauthClient, oauthAccessToken, oauthRefreshToken } = schema;

/**
 * Authorized OAuth connectors (claude.ai etc.), with the name the client
 * informou.
 */
export const listConnectors = (db: Db) =>
  db
    .select({
      clientId: oauthConsent.clientId,
      name: sql<null | string>`${oauthClient.name}`,
      scopes: oauthConsent.scopes,
      authorizedAt: oauthConsent.createdAt,
    })
    .from(oauthConsent)
    .leftJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
    .orderBy(desc(oauthConsent.createdAt));

/**
 * Revoking = deleting consent and tokens; access already issued (JWT) expires
 * in up to 15 min.
 */
export const revokeConnector = (db: Db, clientId: string): Promise<void> =>
  db.transaction(async (tx) => {
    await tx.delete(oauthRefreshToken).where(eq(oauthRefreshToken.clientId, clientId));
    await tx.delete(oauthAccessToken).where(eq(oauthAccessToken.clientId, clientId));
    await tx.delete(oauthConsent).where(eq(oauthConsent.clientId, clientId));
  });
