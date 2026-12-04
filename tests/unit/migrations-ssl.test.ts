import { beforeEach, describe, expect, it, vi } from 'vitest';

const configs: Array<{ connectionString?: string }> = [];

vi.mock('pg', () => ({
  Client: class {
    public constructor(config: { connectionString?: string }) {
      configs.push(config);
    }

    public on(): this {
      return this;
    }

    public connect(): Promise<void> {
      return Promise.reject(new Error('sem rede nos testes'));
    }

    public end(): Promise<void> {
      return Promise.resolve();
    }
  },
}));

const { checkMigrationStatus } = await import('../../src/lib/db/migrations');

describe('checkMigrationStatus', () => {
  beforeEach(() => {
    configs.length = 0;
  });

  it('passes the URL through the explicit TLS mode before connecting', async () => {
    await checkMigrationStatus('postgres://u:secret@db.example.com/main?sslmode=require');

    expect(configs).toHaveLength(1);
    expect(configs[0]?.connectionString).toBe(
      'postgres://u:secret@db.example.com/main?sslmode=verify-full',
    );
  });
});
