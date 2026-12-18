import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as Db from '@/lib/db';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({ after: (): void => undefined }));
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof Db>()),
  getDb: () => ({}),
}));
vi.mock('@/lib/env', () => ({
  getEnv: () => ({ BETTER_AUTH_URL: 'http://localhost:3000', TOKEN_ENCRYPTION_KEY: 'k' }),
}));
vi.mock('@/lib/auth/auth', () => ({ getAuth: () => ({}) }));

const { buildServer } = await import('@/lib/mcp/server');

type Era = 'auto' | 'legacy';

interface Connection {
  client: Client;
  methods: string[];
  /**
   * Resolves when every response body the server sent has ended.
   */
  settled: () => Promise<void>;
}

/**
 * Connects a real MCP client through the route's handler. Like the Next route,
 * only POST is served (anything else is a 405), and every response body is
 * drained so a stream the server leaves open shows up as a body that never
 * ends.
 */
async function connect(era: Era): Promise<Connection> {
  const handler = createMcpHandler(() =>
    buildServer('full', { actor: 'mcp:test', scopes: ['read', 'write', 'prospecting'] }),
  );
  const methods: string[] = [];
  const bodies: Array<Promise<string>> = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const req = new Request(input, init);

    if (req.method !== 'POST') return new Response(null, { status: 405 });

    methods.push(String((JSON.parse(await req.clone().text()) as { method?: string }).method));

    const res = await handler.fetch(req);

    bodies.push(res.clone().text());

    return res;
  };
  const client = new Client(
    { name: 'test', version: '1.0.0' },
    {
      listChanged: { tools: { onChanged: (): void => undefined } },
      versionNegotiation: { mode: era },
    },
  );

  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://localhost:3000/api/mcp'), { fetch }),
  );

  const settled = async (): Promise<void> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('a response stream stayed open')), 2000);
    });

    try {
      await Promise.race([Promise.all(bodies), timeout]);
    } finally {
      clearTimeout(timer);
    }
  };

  return { client, methods, settled };
}

describe.each<Era>(['auto', 'legacy'])('MCP endpoint on serverless (%s era)', (era) => {
  let client: Client | undefined;

  afterEach(async () => {
    await client?.close();
    client = undefined;
  });

  it('does not advertise tool list changes: the list is fixed per deploy and token', async () => {
    const c = await connect(era);

    client = c.client;
    expect(client.getServerCapabilities()?.tools?.listChanged).toBe(false);
  });

  it('leaves no response stream open, which Vercel would hold until maxDuration', async () => {
    const c = await connect(era);

    client = c.client;

    const { tools } = await client.listTools();

    expect(tools.length).toBeGreaterThan(0);
    expect(c.methods).not.toContain('subscriptions/listen');
    await expect(c.settled()).resolves.toBeUndefined();
  });
});
