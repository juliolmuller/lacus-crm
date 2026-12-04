import { Client } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const client = new Client({ connectionString: process.env.DATABASE_URL });

beforeAll(() => client.connect());
afterAll(() => client.end());
// each test runs in a rolled-back transaction
beforeEach(() => client.query('BEGIN'));
afterEach(() => client.query('ROLLBACK'));

const one = async <T = { id: string }>(sql: string, params: unknown[] = []): Promise<T> =>
  (await client.query(sql, params)).rows[0] as T;

async function fixtures() {
  const niche = await one('INSERT INTO niches (name) VALUES ($1) RETURNING id', ['Nicho de teste']);
  const region = await one(
    'INSERT INTO regions (state, city, label) VALUES ($1, $2, $3) RETURNING id',
    ['PR', 'Curitiba', 'PR - Curitiba'],
  );
  const stage = await one(
    "INSERT INTO deal_stages (key, name, color, sort) VALUES ('t', 'T', 'stage-1', 1) RETURNING id",
  );
  const lead = (dnc: boolean): Promise<{ id: string }> =>
    one(
      'INSERT INTO leads (name, niche_id, region_id, do_not_contact) VALUES ($1, $2, $3, $4) RETURNING id',
      ['Lead de teste', niche.id, region.id, dnc],
    );
  const deal = (leadId: string): Promise<{ id: string }> =>
    one(
      "INSERT INTO deals (lead_id, stage_id, title, position) VALUES ($1, $2, 'D', 'a0') RETURNING id",
      [leadId, stage.id],
    );
  const reminder = (
    leadId: string,
    dealId: null | string = null,
  ): Promise<{ id: string; lead_id: string }> =>
    one<{ id: string; lead_id: string }>(
      "INSERT INTO reminders (lead_id, deal_id, title, due_at) VALUES ($1, $2, 'R', now()) RETURNING id, lead_id",
      [leadId, dealId],
    );

  return { lead, deal, reminder };
}

// One SAVEPOINT per expected failure: after an error the transaction is aborted.
async function rejects(run: () => Promise<unknown>): Promise<void> {
  await client.query('SAVEPOINT s');
  await expect(run()).rejects.toThrow('LEAD_DO_NOT_CONTACT');
  await client.query('ROLLBACK TO s');
}

describe('do_not_contact triggers', () => {
  it('blocks a new deal for a marked lead and accepts it for a normal lead', async () => {
    const f = await fixtures();
    const blocked = await f.lead(true);
    const ok = await f.lead(false);

    await rejects(() => f.deal(blocked.id));
    await expect(f.deal(ok.id)).resolves.toBeTruthy();
  });

  it('blocks a new reminder for a marked lead, with or without a deal', async () => {
    const f = await fixtures();
    const ok = await f.lead(false);
    const blocked = await f.lead(true);

    await rejects(() => f.reminder(blocked.id));

    const deal = await f.deal(ok.id);

    await client.query('UPDATE leads SET do_not_contact = true WHERE id = $1', [ok.id]);

    // the sent lead_id belongs to another lead, but the trigger uses the deal lead (marked)
    const other = await f.lead(false);

    await rejects(() => f.reminder(other.id, deal.id));
    await expect(f.reminder(other.id)).resolves.toBeTruthy();
  });
});

describe('reminder lead_id trigger', () => {
  it('forces lead_id = the deal lead on INSERT and UPDATE', async () => {
    const f = await fixtures();
    const a = await f.lead(false);
    const b = await f.lead(false);
    const dealA = await f.deal(a.id);
    const dealB = await f.deal(b.id);
    const r = await f.reminder(b.id, dealA.id);

    expect(r.lead_id).toBe(a.id);

    const updated = await one<{ lead_id: string }>(
      'UPDATE reminders SET deal_id = $1 WHERE id = $2 RETURNING lead_id',
      [dealB.id, r.id],
    );

    expect(updated.lead_id).toBe(b.id);
  });
});

describe('updated_at e integridade', () => {
  it('overwrites updated_at with now() on any UPDATE', async () => {
    const f = await fixtures();
    const lead = await f.lead(false);
    const row = await one<{ updated_at: Date }>(
      "UPDATE leads SET updated_at = '2000-01-01' WHERE id = $1 RETURNING updated_at",
      [lead.id],
    );

    expect(row.updated_at.getFullYear()).toBeGreaterThan(2000);
  });

  it('allows at most one open deal per lead', async () => {
    const f = await fixtures();
    const lead = await f.lead(false);

    await f.deal(lead.id);
    await client.query('SAVEPOINT s');
    await expect(f.deal(lead.id)).rejects.toThrow('deals_one_open_per_lead_idx');
    await client.query('ROLLBACK TO s');
  });
});
