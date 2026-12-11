import { z } from 'zod';

import { type Scope } from '@/lib/auth/mcp-resources';
import { getDb } from '@/lib/db';
import { syncAfterWrite, syncContext } from '@/lib/google/context';
import { runFollowupsJob } from '@/lib/services/jobs';
import {
  allows,
  looksLikePat,
  type VerifiedToken,
  verifyToken,
  withinRateLimit,
} from '@/lib/services/tokens';

import { ApiError, toApiError } from './errors';
import {
  apiUsageLog,
  apiUsageToday,
  completeReminderOp,
  createReminderOp,
  getLeadFull,
  listRemindersOp,
  logInteractionOp,
  type Op,
  queueClaimNext,
  queueComplete,
  searchLeads,
  updateLeadOp,
  updateReminderOp,
  upsertLeadsOp,
} from './ops';

interface Req {
  body: unknown;
  params: Record<string, string>;
  query: URLSearchParams;
  req: Request;
}

interface Route {
  input?: (r: Req) => unknown;
  method: 'GET' | 'PATCH' | 'POST';
  /**
   * Business operation + how to build the input from the request.
   */
  op?: Op;
  path: string; // /leads/:id
  /**
   * Route without an operation (job)
   */
  run?: (r: Req, t: VerifiedToken) => Promise<unknown>;
  scopes: Scope[];
  summary: string;
}

const num = (v: null | string): number | undefined =>
  v === null || v === '' ? undefined : Number(v);
const obj = (b: unknown): object => (b && typeof b === 'object' ? (b as object) : {});

export const routes: Route[] = [
  {
    method: 'GET',
    path: '/leads',
    summary: 'Searches leads (up to 50 per page, with a cursor)',
    scopes: ['read'],
    op: searchLeads,
    input: ({ query: q }) => ({
      query: q.get('query') ?? q.get('q') ?? undefined,
      status: q.get('status')?.split(',').filter(Boolean),
      nicheId: num(q.get('nicheId')),
      regionLabel: q.get('regionLabel') ?? undefined,
      minScore: num(q.get('minScore')),
      hasOpenDeal: q.has('hasOpenDeal') ? q.get('hasOpenDeal') === 'true' : undefined,
      limit: num(q.get('limit')),
      cursor: q.get('cursor') ?? undefined,
    }),
  },
  {
    method: 'POST',
    path: '/leads/upsert',
    summary:
      'Creates or updates leads from prospecting (idempotent by runId); opens their "A diagnosticar" deal',
    scopes: ['write', 'prospecting'],
    op: upsertLeadsOp,
    input: ({ body }) => body,
  },
  {
    method: 'GET',
    path: '/leads/:id',
    summary: 'Full lead with deal, interactions and reminders',
    scopes: ['read'],
    op: getLeadFull,
    input: ({ params }) => ({ id: params.id }),
  },
  {
    method: 'PATCH',
    path: '/leads/:id',
    summary: 'Atualiza campos permitidos do lead',
    scopes: ['write'],
    op: updateLeadOp,
    input: ({ params, body }) => ({ id: params.id, patch: body }),
  },
  {
    method: 'POST',
    path: '/leads/:id/interactions',
    summary:
      'Logs an interaction (does not move the deal or the status, unless advance_deal/sync_lead_status)',
    scopes: ['write'],
    op: logInteractionOp,
    input: ({ params, body }) => ({ ...obj(body), leadId: params.id }),
  },
  {
    method: 'POST',
    path: '/queue/claim',
    summary: 'Claims the next queue item (30 min lease)',
    scopes: ['prospecting'],
    op: queueClaimNext,
    input: ({ body }) => body,
  },
  {
    method: 'POST',
    path: '/queue/:position/complete',
    summary: 'Conclui o item da fila (idempotente)',
    scopes: ['prospecting'],
    op: queueComplete,
    input: ({ params, body }) => ({ ...obj(body), position: Number(params.position) }),
  },
  {
    method: 'GET',
    path: '/api-usage/today',
    summary: 'Uso da API de Places hoje',
    scopes: ['prospecting'],
    op: apiUsageToday,
    input: () => ({}),
  },
  {
    method: 'POST',
    path: '/api-usage',
    summary: 'Logs API usage (unique per runId)',
    scopes: ['prospecting'],
    op: apiUsageLog,
    input: ({ body }) => body,
  },
  {
    method: 'GET',
    path: '/reminders',
    summary: 'Lembretes abertos: range=overdue|today|next7',
    scopes: ['read'],
    op: listRemindersOp,
    input: ({ query: q }) => ({
      range: q.get('range') ?? undefined,
      limit: num(q.get('limit')),
      cursor: q.get('cursor') ?? undefined,
    }),
  },
  {
    method: 'POST',
    path: '/reminders',
    summary: 'Creates a reminder (optional ready-to-send message)',
    scopes: ['write'],
    op: createReminderOp,
    input: ({ body }) => body,
  },
  {
    method: 'PATCH',
    path: '/reminders/:id',
    summary: 'Edits an open reminder, including its ready-to-send message',
    scopes: ['write'],
    op: updateReminderOp,
    input: ({ params, body }) => ({ ...obj(body), id: params.id }),
  },
  {
    method: 'POST',
    path: '/reminders/:id/complete',
    summary: 'Completes a reminder (optional completedAt for a backdated completion)',
    scopes: ['write'],
    op: completeReminderOp,
    input: ({ params, body }) => ({ ...obj(body), id: params.id }),
  },
  {
    method: 'POST',
    path: '/jobs/followups',
    summary: 'Triggers the follow-ups job (the X-Run-Id header makes the call idempotent)',
    scopes: ['write'],
    run: ({ req }) =>
      runFollowupsJob(getDb(), syncContext(), { executionId: req.headers.get('x-run-id') }),
  },
];

const compile = (path: string): RegExp =>
  new RegExp(`^${path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`);
const compiled = routes.map((r) => ({ r, re: compile(r.path) }));

/**
 * Authenticates a PAT (REST only accepts PATs; OAuth belongs to MCP).
 */
export async function authenticate(req: Request, need: Scope[]): Promise<VerifiedToken> {
  const bearer = /^Bearer\s+(\S.*)$/i.exec(req.headers.get('authorization') ?? '')?.[1];

  if (!bearer || !looksLikePat(bearer))
    throw new ApiError('unauthorized', 'Missing or invalid token');

  const v = await verifyToken(getDb(), bearer);

  if (!v.ok) throw new ApiError('unauthorized', 'Invalid, revoked or expired token');

  if (!withinRateLimit(v.token.id))
    throw new ApiError('rate_limited', 'Limit of 120 requests per minute');

  if (!allows(v.token.scopes, need))
    throw new ApiError('forbidden', `Required scope: ${need.join(' or ')}`);

  return v.token;
}

/**
 * Request body as JSON: empty means `{}`, a body that is not valid JSON or not
 * a JSON object is a `validation_error` (never silently replaced by `{}`, which
 * would run an operation such as a completion without the fields the caller
 * sent).
 */
async function readBody(req: Request): Promise<unknown> {
  const text = await req.text();

  if (!text.trim()) return {};

  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ApiError('validation_error', 'Request body is not valid JSON');
  }

  // `null`, arrays and primitives would be turned into `{}` by `obj()`, so a completion would
  // run "now" without the fields the caller meant to send
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ApiError('validation_error', 'Request body must be a JSON object');
  }

  return parsed;
}

export async function handleRest(req: Request, path: string): Promise<Response> {
  const headers = { 'cache-control': 'no-store' };

  try {
    const url = new URL(req.url);
    let hit: { params: Record<string, string>; r: Route } | undefined;
    let pathMatched = false;
    for (const { r, re } of compiled) {
      const m = re.exec(path);

      if (!m) continue;

      pathMatched = true;

      if (r.method === req.method) hit = { r, params: m.groups ?? {} };
    }

    if (!hit) {
      if (pathMatched) throw new ApiError('validation_error', 'Method not allowed');

      throw new ApiError('not_found', 'Route not found');
    }

    const token = await authenticate(req, hit.r.scopes);
    const body = req.method === 'GET' ? undefined : await readBody(req);
    const r: Req = { params: hit.params, query: url.searchParams, body, req };
    let data: unknown;

    if (hit.r.op) {
      const args = hit.r.op.input.parse(hit.r.input!(r));

      data = await hit.r.op.run(args as never, { db: getDb(), actor: `mcp:${token.id}` });
      syncAfterWrite(hit.r.op.scopes);
    } else data = await hit.r.run!(r, token);

    return Response.json(data, { headers });
  } catch (e) {
    const err = toApiError(e);

    return Response.json(err.body(), { status: err.status, headers });
  }
}

/**
 * OpenAPI 3.1 generated from the operations' Zod schemas (Zod v4
 * `z.toJSONSchema`).
 */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- the inferred OpenAPI document is the clearest description
export function openApi(baseUrl: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of routes) {
    const p = r.path.replace(/:(\w+)/g, '{$1}');
    const params = [...r.path.matchAll(/:(\w+)/g)].map((m) => ({
      name: m[1],
      in: 'path',
      required: true,
      schema: { type: m[1] === 'position' ? 'integer' : 'string' },
    }));
    const schema = r.op ? z.toJSONSchema(r.op.input, { io: 'input' }) : null;
    const isQuery = r.method === 'GET';

    (paths[p] ??= {})[r.method.toLowerCase()] = {
      summary: r.summary,
      description: r.op?.description,
      security: [{ bearer: r.scopes }],
      parameters: [
        ...params,
        ...(isQuery && schema && 'properties' in schema
          ? Object.entries(schema.properties as Record<string, unknown>).map(([name, s]) => ({
              name,
              in: 'query',
              schema: s,
            }))
          : []),
      ],
      ...(!isQuery && schema
        ? { requestBody: { content: { 'application/json': { schema } } } }
        : {}),
      responses: {
        '200': { description: 'OK' },
        '401': { $ref: '#/components/responses/Error' },
        '403': { $ref: '#/components/responses/Error' },
        '422': { $ref: '#/components/responses/Error' },
      },
    };
  }

  return {
    openapi: '3.1.0',
    info: { title: 'Lacus CRM API', version: '1.0.0' },
    servers: [{ url: `${baseUrl}/api/v1` }],
    paths,
    components: {
      securitySchemes: {
        bearer: { type: 'http', scheme: 'bearer', description: 'Token pessoal lcrm_...' },
      },
      responses: {
        Error: {
          description: 'Error',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  error: {
                    type: 'object',
                    properties: {
                      code: { type: 'string' },
                      message: { type: 'string' },
                      details: {},
                    },
                    required: ['code', 'message'],
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}
