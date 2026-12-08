import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { type APIRequestContext, expect, test } from '@playwright/test';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';

import { query, removeLeads, seedDeals } from './db';
import { pointToE2eDatabase } from './env';

pointToE2eDatabase();

type McpTool = Awaited<ReturnType<Client['listTools']>>['tools'][number];

/**
 * Real HTTP against the app: authentication, scopes and MCP connectors. Creates
 * its own tokens and, in the write tests, changes fixture leads of the
 * `<db>_e2e` (recreated on every run; each project uses a different lead).
 */
// no afterAll/end(): the same worker runs the file in both projects; the idle pool closes on its own
const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 1,
  idleTimeoutMillis: 1000,
  allowExitOnIdle: true,
});

// cleans up tokens from earlier runs (not this one's: there are two workers in parallel)
test.beforeAll(() =>
  db.query(
    "delete from api_tokens where name like 'e2e-%' and created_at < now() - interval '10 minutes'",
  ),
);

async function pat(scopes: string[], revoked = false): Promise<string> {
  const token = `lcrm_${randomBytes(32).toString('base64url')}`;

  await db.query(
    `insert into api_tokens (name, token_prefix, token_hash, scopes, revoked_at) values ($1,$2,$3,$4,$5)`,
    [
      `e2e-${Date.now()}`,
      token.slice(0, 8),
      createHash('sha256').update(token).digest('hex'),
      scopes,
      revoked ? new Date() : null,
    ],
  );

  return token;
}

const rpc = (name: string, args: object = {}) => ({
  jsonrpc: '2.0',
  id: 1,
  method: 'tools/call',
  params: { name, arguments: args },
});
const H = (
  token?: string,
): { 'accept': string; 'authorization'?: string | undefined; 'content-type': string } => ({
  'content-type': 'application/json',
  'accept': 'application/json, text/event-stream',
  ...(token ? { authorization: `Bearer ${token}` } : {}),
});

test('without a token: 401 with WWW-Authenticate pointing at the resource metadata', async ({
  request,
}) => {
  for (const path of ['/api/mcp', '/api/mcp/prospecting']) {
    const r = await request.post(path, { headers: H(), data: rpc('crm_search_leads') });

    expect(r.status()).toBe(401);
    expect(r.headers()['www-authenticate']).toContain(
      `resource_metadata="http://localhost:3100/.well-known/oauth-protected-resource${path}"`,
    );
  }
});

test('token revogado: 401', async ({ request }) => {
  const r = await request.post('/api/mcp', {
    headers: H(await pat(['read'], true)),
    data: rpc('crm_search_leads'),
  });

  expect(r.status()).toBe(401);
});

test('a prospecting token does not call crm_update_lead: 403', async ({ request }) => {
  const r = await request.post('/api/mcp', {
    headers: H(await pat(['prospecting'])),
    data: rpc('crm_update_lead', { id: '00000000-0000-4000-8000-000000000000', patch: {} }),
  });

  expect(r.status()).toBe(403);
  expect(r.headers()['www-authenticate']).toContain('insufficient_scope');
});

test('REST: 401 without a token, 403 with the wrong scope, error format', async ({ request }) => {
  const none = await request.get('/api/v1/leads');

  expect(none.status()).toBe(401);
  expect((await none.json()).error.code).toBe('unauthorized');

  const wrong = await request.get('/api/v1/leads', {
    headers: { authorization: `Bearer ${await pat(['prospecting'])}` },
  });

  expect(wrong.status()).toBe(403);
  expect((await wrong.json()).error.code).toBe('forbidden');
});

test('the official SDK lists the tools: full and prospecting only', async () => {
  const listTools = async (path: string, token: string): Promise<McpTool[]> => {
    const client = new Client({ name: 'e2e', version: '1.0.0' });

    try {
      await client.connect(
        new StreamableHTTPClientTransport(new URL(`http://localhost:3100${path}`), {
          requestInit: { headers: { authorization: `Bearer ${token}` } },
        }),
      );

      const { tools } = await client.listTools();

      if (path === '/api/mcp/prospecting') {
        const r = await client.callTool({ name: 'api_usage_today', arguments: {} });

        expect(r.structuredContent).toMatchObject({ remaining: expect.any(Number) });
      }

      return tools;
    } finally {
      await client.close();
    }
  };
  const names = async (path: string, token: string): Promise<string[]> =>
    (await listTools(path, token)).map((t) => t.name).sort();
  const all = await names('/api/mcp', await pat(['read', 'write', 'prospecting']));

  expect(all).toHaveLength(25);
  expect(all).toContain('crm_update_reminder');
  expect(all).toContain('crm_update_lead');
  expect(all).toContain('crm_update_deal');
  expect(all).toContain('crm_snooze_deal');
  expect(all).toContain('crm_unsnooze_deal');

  const logTool = (await listTools('/api/mcp', await pat(['read', 'write']))).find(
    (t) => t.name === 'crm_log_interaction',
  );

  expect(Object.keys(logTool?.inputSchema.properties ?? {})).toContain('body');

  const sub = await names('/api/mcp/prospecting', await pat(['prospecting']));

  expect(sub).toEqual(
    [
      'api_usage_log',
      'api_usage_today',
      'crm_upsert_leads',
      'niches_list',
      'queue_claim_next',
      'queue_complete',
      'regions_list',
    ].sort(),
  );

  const readOnly = await names('/api/mcp', await pat(['read']));

  expect(readOnly).not.toContain('crm_update_lead');
  expect(readOnly).not.toContain('crm_update_deal');
  expect(readOnly).not.toContain('crm_snooze_deal');
  expect(readOnly).not.toContain('crm_unsnooze_deal');
});

for (const [tool, args] of [
  ['crm_snooze_deal', { dealId: '00000000-0000-4000-8000-000000000000', resume_on: '2099-01-01' }],
  ['crm_unsnooze_deal', { dealId: '00000000-0000-4000-8000-000000000000' }],
] as const)
  test(`a read-only token cannot call ${tool}: 403`, async ({ request }) => {
    const res = await request.post('/api/mcp', {
      headers: H(await pat(['read'])),
      data: rpc(tool, args),
    });

    expect(res.status()).toBe(403);
    expect(res.headers()['www-authenticate']).toContain('insufficient_scope');
  });

test('a read-only token cannot call crm_update_deal: 403', async ({ request }) => {
  const res = await request.post('/api/mcp', {
    headers: H(await pat(['read'])),
    data: rpc('crm_update_deal', { dealId: '00000000-0000-4000-8000-000000000000', value: 1 }),
  });

  expect(res.status()).toBe(403);
  expect(res.headers()['www-authenticate']).toContain('insufficient_scope');
});

test('crm_dashboard_summary through the official SDK: {}, 7, 30, 90, "all" and "30"', async () => {
  const client = new Client({ name: 'e2e', version: '1.0.0' });

  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://localhost:3100/api/mcp'), {
      requestInit: { headers: { authorization: `Bearer ${await pat(['read'])}` } },
    }),
  );

  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === 'crm_dashboard_summary');
  const props = tool?.inputSchema.properties as Record<string, { default?: unknown }> | undefined;

  expect(props?.period?.default).toBe(30);

  const calls = [
    {},
    { period: 7 },
    { period: 30 },
    { period: 90 },
    { period: 'all' },
    { period: '30' },
  ];

  for (const args of calls) {
    const r = await client.callTool({ name: 'crm_dashboard_summary', arguments: args });

    expect(r.isError, JSON.stringify(args)).toBeFalsy();
    expect(r.structuredContent).toHaveProperty('kpis');
  }

  await client.close();
});

test('OAuth metadata: protected resource and authorization server (CIMD, no DCR)', async ({
  request,
}) => {
  for (const path of ['/api/mcp', '/api/mcp/prospecting']) {
    const prm = await (await request.get(`/.well-known/oauth-protected-resource${path}`)).json();

    expect(prm.resource).toBe(`http://localhost:3100${path}`);
    expect(prm.authorization_servers).toEqual(['http://localhost:3100/api/auth']);
  }
  const as = await (await request.get('/.well-known/oauth-authorization-server/api/auth')).json();

  expect(as.client_id_metadata_document_supported).toBe(true);
  expect(as.token_endpoint_auth_methods_supported).toContain('none');
  expect(as.code_challenge_methods_supported).toEqual(['S256']);
  expect(as.registration_endpoint).toBeUndefined();
});

test('REST with a PAT: lists leads, public openapi and the follow-ups job with the write scope', async ({
  request,
}) => {
  const full = { authorization: `Bearer ${await pat(['read', 'write', 'prospecting'])}` };
  const list = await request.get('/api/v1/leads?limit=2', { headers: full });

  expect(list.status()).toBe(200);
  expect((await list.json()).items.length).toBeLessThanOrEqual(2);

  const today = await request.get('/api/v1/api-usage/today', { headers: full });

  expect(await today.json()).toMatchObject({ requestsToday: expect.any(Number) });

  const bad = await request.get('/api/v1/reminders?range=nope', { headers: full });

  expect(bad.status()).toBe(422);

  const spec = await request.get('/api/v1/openapi.json');

  expect(spec.status()).toBe(200);

  const doc = await spec.json();

  expect(Object.keys(doc.paths)).toContain('/queue/{position}/complete');

  const interactionProps =
    doc.paths['/leads/{id}/interactions'].post.requestBody.content['application/json'].schema
      .properties;
  const bodySchema = interactionProps.body;

  expect(Object.keys(interactionProps)).toEqual(
    expect.arrayContaining(['advance_deal', 'sync_lead_status']),
  );

  // nullable becomes anyOf: [string with maxLength, null]
  expect(JSON.stringify(bodySchema)).toContain('"maxLength":5000');

  const tooLong = await request.post(`/api/v1/leads/${randomUUID()}/interactions`, {
    headers: full,
    data: { type: 'note', direction: 'internal', summary: 'x', body: 'x'.repeat(5001) },
  });

  expect(tooLong.status()).toBe(422);
  expect((await tooLong.json()).error.code).toBe('validation_error');

  const noScope = await request.post('/api/jobs/followups', {
    headers: { authorization: `Bearer ${await pat(['read'])}` },
  });

  expect(noScope.status()).toBe(401);

  const job = await request.post('/api/jobs/followups', {
    headers: { ...full, 'x-run-id': `e2e-${Date.now()}` },
  });

  expect(job.status()).toBe(200);
});

test('REST: a malformed or non-object JSON body is a validation_error, never an empty body', async ({
  request,
}) => {
  const token = await pat(['read', 'write']);
  const r = await request.post(`/api/v1/reminders/${randomUUID()}/complete`, {
    headers: { 'authorization': `Bearer ${token}`, 'content-type': 'application/json' },
    data: Buffer.from('{"completedAt":"2026-12-01T14:30:00-03:00"'),
  });

  expect(r.status()).toBe(422);
  expect((await r.json()).error.code).toBe('validation_error');

  // valid JSON that is not an object must not collapse into `{}` either
  for (const raw of ['null', '[]', '"2026-12-01"', '42']) {
    const bad = await request.post(`/api/v1/reminders/${randomUUID()}/complete`, {
      headers: { 'authorization': `Bearer ${token}`, 'content-type': 'application/json' },
      data: Buffer.from(raw),
    });

    expect(bad.status(), raw).toBe(422);
    expect((await bad.json()).error.code, raw).toBe('validation_error');
  }
});

test('a bearer that is not a PAT goes on to OAuth: an invalid JWT gives 401', async ({
  request,
}) => {
  const r = await request.post('/api/mcp', { headers: H('a.b.c'), data: rpc('crm_search_leads') });

  expect(r.status()).toBe(401);
  expect(r.headers()['www-authenticate']).toContain('resource_metadata=');
});

interface ToolReply {
  result: {
    content: Array<{ text: string }>;
    isError?: boolean;
    structuredContent?: Record<string, unknown>;
  };
}

test.describe('escrita via MCP: crm_update_lead e crm_save_diagnosis', () => {
  const callTool = async (
    request: APIRequestContext,
    token: string,
    name: string,
    args: object,
  ): Promise<ToolReply> => {
    const r = await request.post('/api/mcp', { headers: H(token), data: rpc(name, args) });

    const body = await r.text();
    // the response comes as SSE (`event: message\ndata: {...}`) or plain JSON
    const data = body.split('\n').find((l) => l.startsWith('data:'));

    return JSON.parse(data ? data.slice(5) : body);
  };
  // one lead per project: both projects run this file in parallel
  const leadId = async (projectName: string): Promise<string> => {
    const { rows } = await db.query<{ id: string }>(
      'select id from leads order by name_normalized, id limit 4',
    );

    return rows[projectName === 'mobile' ? 1 : 0]!.id;
  };

  test('one field writes, an empty patch is a no-op and a diagnosis writes fields and a note', async ({
    request,
  }, info) => {
    const token = await pat(['read', 'write']);
    const id = await leadId(info.project.name);
    const channel = `WhatsApp ${Date.now()}`;
    const upd = await callTool(request, token, 'crm_update_lead', { id, patch: { channel } });

    expect(upd.result.isError).toBeFalsy();
    expect(upd.result.structuredContent?.channel).toBe(channel);

    const { rows } = await db.query<{ channel: string }>('select channel from leads where id=$1', [
      id,
    ]);

    expect(rows[0]?.channel).toBe(channel);

    const empty = await callTool(request, token, 'crm_update_lead', { id, patch: {} });

    expect(empty.result.isError).toBeFalsy();
    expect(empty.result.structuredContent?.id).toBe(id);
    expect(empty.result.structuredContent?.channel).toBe(channel);

    const diag = await callTool(request, token, 'crm_save_diagnosis', {
      id,
      patch: { website_status: 'good', session_url: 'https://claude.ai/x' },
      diagnosis: `Diagnóstico e2e ${channel}`,
    });

    expect(diag.result.isError).toBeFalsy();
    expect(diag.result.structuredContent?.interactionId).not.toBeNull();
    expect(diag.result.structuredContent?.dealMoved).toMatchObject({ moved: false });
  });

  test('a diagnosis only suggests by default and moves with advance and sync_lead_status', async ({
    request,
  }) => {
    const token = await pat(['read', 'write']);
    const [lead] = await seedDeals([`E2E Diagnóstico ${randomUUID()}`], 'to_diagnose');
    const id = lead!.id;
    const state = async (): Promise<{ stage: string; status: string }> =>
      (
        await query<{ stage: string; status: string }>(
          `select s.key as stage, l.contact_status as status
             from deals d join deal_stages s on s.id = d.stage_id join leads l on l.id = d.lead_id
            where l.id = $1`,
          [id],
        )
      )[0]!;

    try {
      await query("update leads set contact_status = 'new' where id = $1", [id]);

      const padrao = await callTool(request, token, 'crm_save_diagnosis', { id, patch: {} });

      expect(padrao.result.isError).toBeFalsy();
      expect(padrao.result.structuredContent?.dealMoved).toMatchObject({
        moved: false,
        suggested: true,
      });
      expect(padrao.result.structuredContent?.leadStatus).toMatchObject({
        applied: null,
        proposed: { from: 'new', to: 'to_contact' },
      });
      expect(await state()).toEqual({ stage: 'to_diagnose', status: 'new' });

      const explicito = await callTool(request, token, 'crm_save_diagnosis', {
        id,
        patch: {},
        advance: true,
        sync_lead_status: true,
      });

      expect(explicito.result.structuredContent?.dealMoved).toMatchObject({ moved: true });
      expect(explicito.result.structuredContent?.leadStatus).toMatchObject({
        applied: { from: 'new', to: 'to_contact' },
      });
      expect(await state()).toEqual({ stage: 'to_contact', status: 'to_contact' });
    } finally {
      await removeLeads([id]);
    }
  });

  test('an invalid patch is an error and the field path shows up', async ({ request }, info) => {
    const token = await pat(['read', 'write']);
    const id = await leadId(info.project.name);

    for (const [patch, field] of [
      [{ nope: 1 }, 'nope'],
      [{ priority: 'x' }, 'priority'],
    ] as const) {
      const r = await callTool(request, token, 'crm_update_lead', { id, patch });

      // the SDK may refuse before our handler; in both cases the refused field shows up
      expect(r.result.isError).toBe(true);
      expect(JSON.stringify(r)).toContain(field);
    }
  });

  test('a future occurredAt or completedAt is a tool error with the field path', async ({
    request,
  }, info) => {
    const token = await pat(['read', 'write']);
    const id = await leadId(info.project.name);
    const future = new Date(Date.now() + 3_600_000).toISOString();

    for (const [tool, args, field] of [
      [
        'crm_log_interaction',
        { leadId: id, type: 'note', direction: 'internal', summary: 'x', occurredAt: future },
        'occurredAt',
      ],
      ['crm_complete_reminder', { id: randomUUID(), completedAt: future }, 'completedAt'],
    ] as const) {
      const r = await callTool(request, token, tool, args);

      info.annotations.push({ type: tool, description: JSON.stringify(r) });
      expect(r.result.isError, tool).toBe(true);
      // refused by the SDK before the handler: text only, no structured `error.code` (docs/OPERATIONS.md)
      expect(r.result.structuredContent, tool).toBeUndefined();
      expect(r.result.content[0]?.text, tool).toMatch(/^Input validation error/);
      expect(r.result.content[0]?.text, tool).toContain(`${field}: Date cannot be in the future`);
    }
  });

  test('a patch sent as a JSON string is refused', async ({ request }, info) => {
    const token = await pat(['read', 'write']);
    const id = await leadId(info.project.name);
    const r = await callTool(request, token, 'crm_update_lead', {
      id,
      patch: '{"channel":"WhatsApp"}',
    });

    expect(r.result.isError).toBe(true);
    info.annotations.push({ type: 'patch-string', description: JSON.stringify(r.result.content) });
  });
});

test('REST: POST /reminders and PATCH /reminders/:id carry the ready-to-send message', async ({
  request,
}) => {
  const [lead] = await seedDeals([`E2E REST Lembrete ${randomUUID().slice(0, 8)}`], null);

  try {
    await query(
      "update leads set phone_e164 = '+5541999990000', email = 'rest@clinica.example' where id = $1",
      [lead!.id],
    );

    const headers = { authorization: `Bearer ${await pat(['read', 'write'])}` };
    const created = await request.post('/api/v1/reminders', {
      headers,
      data: {
        leadId: lead!.id,
        title: 'Mensagem 1',
        dueAt: '2030-01-10T09:00:00-03:00',
        message: { channel: 'whatsapp', body: 'Olá!' },
      },
    });

    expect(created.status()).toBe(200);

    const r = await created.json();

    expect(r).toMatchObject({
      messageChannel: 'whatsapp',
      waLink: 'https://wa.me/5541999990000?text=Ol%C3%A1!',
      mailtoLink: null,
    });

    const patched = await request.patch(`/api/v1/reminders/${r.id}`, {
      headers,
      data: { message: { channel: 'email', body: 'Corpo', subject: 'S', bcc: 'a@x.com' } },
    });

    expect(await patched.json()).toMatchObject({
      messageChannel: 'email',
      waLink: null,
      mailtoLink: 'mailto:rest%40clinica.example?subject=S&bcc=a%40x.com&body=Corpo',
    });

    const cleared = await request.patch(`/api/v1/reminders/${r.id}`, {
      headers,
      data: { message: null },
    });

    expect(await cleared.json()).toMatchObject({ messageChannel: null, mailtoLink: null });

    const empty = await request.patch(`/api/v1/reminders/${r.id}`, { headers, data: {} });

    expect(empty.status()).toBe(422);

    const bad = await request.post('/api/v1/reminders', {
      headers,
      data: {
        leadId: lead!.id,
        title: 'x',
        dueAt: '2030-01-10T09:00:00-03:00',
        message: { channel: 'email', body: 'Oi', bcc: 'nope' },
      },
    });

    expect(bad.status()).toBe(422);

    const readOnly = await request.post('/api/v1/reminders', {
      headers: { authorization: `Bearer ${await pat(['read'])}` },
      data: { leadId: lead!.id, title: 'x', dueAt: '2030-01-10T09:00:00-03:00' },
    });

    expect(readOnly.status()).toBe(403);
  } finally {
    await removeLeads([lead!.id]);
  }
});
