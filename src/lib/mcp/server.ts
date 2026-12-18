import { requireMcpAuth } from '@better-auth/mcp';
import {
  type AuthInfo,
  createMcpHandler,
  type McpHttpHandler,
  McpServer,
} from '@modelcontextprotocol/server';

import { toApiError } from '@/lib/api/errors';
import { ALL_OPS, type Op } from '@/lib/api/ops';
import { getAuth } from '@/lib/auth/auth';
import { mcpResources } from '@/lib/auth/mcp-resources';
import { getDb } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { syncAfterWrite } from '@/lib/google/context';
import { allows, looksLikePat, verifyToken, withinRateLimit } from '@/lib/services/tokens';

import { toolError } from './tool-error';

export type Kind = 'full' | 'prospecting';

interface Principal {
  actor: string;
  scopes: string[];
}

const visible = (kind: Kind): Op[] =>
  ALL_OPS.filter(
    (o) => kind === 'full' || ('prospecting' in o && o.prospecting),
  ) as unknown as Op[];

const MAX_TEXT = 8000;
const summary = (r: unknown): string => {
  const o = r as null | Record<string, unknown>;

  if (o && Array.isArray(o.items))
    return `${o.items.length} item(s)${o.nextCursor ? ', more available (nextCursor)' : ''}`;

  if (o && Array.isArray(o.created))
    return `criados ${o.created.length}, atualizados ${(o.updated as unknown[]).length}, ignorados ${(o.skipped as unknown[]).length}${
      Array.isArray(o.dealsCreated) ? `, negociações abertas ${o.dealsCreated.length}` : ''
    }`;

  return 'ok';
};

/**
 * The tool list is fixed per deploy and token, so the server never announces a
 * change. The SDK advertises `tools.listChanged` by default, and on that bit a
 * 2026-era client (claude.ai) keeps a `subscriptions/listen` stream open; on
 * Vercel that stream runs until `maxDuration` and ends as a timeout, billed as
 * function time. See docs/DECISIONS.md.
 */
const SERVER_OPTIONS = { capabilities: { tools: { listChanged: false } } };

/**
 * One tool = one business operation (`src/lib/api/ops.ts`); MCP only valida,
 * chama e formata.
 */
export function buildServer(kind: Kind, p: Principal): McpServer {
  const server = new McpServer({ name: 'lacus-crm', version: '1.0.0' }, SERVER_OPTIONS);
  for (const o of visible(kind)) {
    if (!allows(p.scopes, o.scopes)) continue;

    server.registerTool(
      o.name,
      { description: o.description, inputSchema: o.input as never },
      (async (args: unknown) => {
        try {
          const result = JSON.parse(
            JSON.stringify(await o.run(args as never, { db: getDb(), actor: p.actor })),
          );

          syncAfterWrite(o.scopes);

          const text = `${summary(result)}\n${JSON.stringify(result)}`.slice(0, MAX_TEXT);

          return { content: [{ type: 'text', text }], structuredContent: result };
        } catch (e) {
          return toolError(toApiError(e));
        }
      }) as never,
    );
  }

  return server;
}

const handlers = new Map<Kind, ReturnType<typeof createMcpHandler>>();
const handlerFor = (kind: Kind): McpHttpHandler => {
  let h = handlers.get(kind);

  if (!h) {
    // default legacy ('stateless'): also serves 2025 clients (claude.ai, Claude Code) without a session
    h = createMcpHandler((ctx) =>
      buildServer(kind, {
        actor: String(ctx.authInfo?.extra?.actor ?? 'mcp:unknown'),
        scopes: ctx.authInfo?.scopes ?? [],
      }),
    );
    handlers.set(kind, h);
  }

  return h;
};

const resourceOf = (kind: Kind): string => {
  const r = mcpResources(getEnv().BETTER_AUTH_URL);

  return kind === 'full' ? r.main : r.prospecting;
};
const metadataUrl = (kind: Kind): string => {
  const u = new URL(resourceOf(kind));

  return `${u.origin}/.well-known/oauth-protected-resource${u.pathname}`;
};

const rpcError = (status: number, message: string, headers: HeadersInit = {}): Response =>
  Response.json(
    { jsonrpc: '2.0', error: { code: -32001, message }, id: null },
    { status, headers },
  );

/**
 * 403 if the body calls a tool the token cannot use (SPEC 9: 401 without a
 * token, 403 without a scope).
 */
async function scopeGate(
  req: Request,
  kind: Kind,
  scopes: string[],
): Promise<{ denied: Response; text?: undefined } | { denied?: undefined; text: string }> {
  const text = await req.text();
  let calls: Array<{ method?: string; params?: { name?: string } }> = [];

  try {
    const j = JSON.parse(text);

    calls = Array.isArray(j) ? j : [j];
  } catch {
    // invalid body: the MCP handler responds with the protocol error
  }

  for (const c of calls) {
    if (c.method !== 'tools/call') continue;

    const o = visible(kind).find((x) => x.name === c.params?.name);

    if (o && !allows(scopes, o.scopes))
      return {
        denied: rpcError(403, `Insufficient scope for ${o.name}`, {
          'WWW-Authenticate': `Bearer error="insufficient_scope", scope="${o.scopes.join(' ')}", resource_metadata="${metadataUrl(kind)}"`,
        }),
      };
  }

  return { text };
}

async function serve(req: Request, kind: Kind, p: Principal): Promise<Response> {
  const gate = await scopeGate(req, kind, p.scopes);

  if (gate.denied) return gate.denied;

  const authInfo: AuthInfo = {
    token: 'redacted',
    clientId: p.actor,
    scopes: p.scopes,
    extra: { actor: p.actor },
  };
  const next = new Request(req.url, { method: 'POST', headers: req.headers, body: gate.text });

  return handlerFor(kind).fetch(next, { authInfo, parsedBody: safeJson(gate.text) });
}
const safeJson = (t: string): unknown => {
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
};

/**
 * PAT first (hash in the database); any other bearer goes on to token OAuth
 * (JWT).
 */
export function mcpPost(kind: Kind) {
  let oauth: ((req: Request) => Promise<Response>) | undefined;

  return async function POST(req: Request): Promise<Response> {
    const bearer = /^Bearer\s+(\S.*)$/i.exec(req.headers.get('authorization') ?? '')?.[1];

    if (bearer && looksLikePat(bearer)) {
      const v = await verifyToken(getDb(), bearer);

      if (!v.ok)
        return rpcError(401, 'Invalid, revoked or expired token', {
          'WWW-Authenticate': `Bearer error="invalid_token", resource_metadata="${metadataUrl(kind)}"`,
        });

      if (!withinRateLimit(v.token.id))
        return rpcError(429, 'Limit of 120 requests per minute', { 'Retry-After': '60' });

      return serve(req, kind, { actor: `mcp:${v.token.id}`, scopes: v.token.scopes });
    }

    oauth ??= requireMcpAuth(
      getAuth() as unknown as Parameters<typeof requireMcpAuth>[0], // type of the app's `verification.modelName`
      (r, claims) =>
        serve(r, kind, {
          actor: `mcp:oauth:${String(claims.azp ?? claims.client_id ?? claims.sub)}`,
          scopes: String(claims.scope ?? '')
            .split(' ')
            .filter(Boolean),
        }),
      {
        resource: resourceOf(kind),
        challengeScopes: kind === 'full' ? ['read', 'write', 'prospecting'] : ['prospecting'],
      },
    );

    return oauth(req);
  };
}
