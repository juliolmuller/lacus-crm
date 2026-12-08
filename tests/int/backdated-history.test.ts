import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';

import { toApiError } from '@/lib/api/errors';
import { ALL_OPS, completeReminderOp, getLeadFull, logInteractionOp, type Op } from '@/lib/api/ops';
import { routes } from '@/lib/api/rest';
import { type Db } from '@/lib/db';
import { logInteraction } from '@/lib/services/interactions';
import { completeReminder, createReminder } from '@/lib/services/reminders';

import { inTx, schema } from './db';

// the REST module imports server-only code (Google sync); the test only reads its route table
vi.mock('server-only', () => ({}));

const { leads, niches, regions, interactions, reminders, followupRules } = schema;

const HOUR = 3_600_000;
const ago = (ms: number): Date => new Date(Date.now() - ms);

async function world(tx: Db): Promise<string> {
  const [niche] = await tx.insert(niches).values({ name: 'N', ticket: 'high' }).returning();
  const [region] = await tx
    .insert(regions)
    .values({ state: 'PR', city: 'Curitiba', label: 'PR - Curitiba' })
    .returning();
  const [l] = await tx
    .insert(leads)
    .values({ name: 'Lead 1', nameNormalized: 'lead 1', nicheId: niche!.id, regionId: region!.id })
    .returning();

  return l!.id;
}

const note = { type: 'note', direction: 'internal', summary: 'Registro' } as const;
const interactionRow = async (tx: Db, leadId: string) =>
  (await tx.select().from(interactions).where(eq(interactions.leadId, leadId)))[0]!;

describe('logInteraction recordedAt', () => {
  it('flags an interaction backdated beyond the tolerance, with the real recording time', () =>
    inTx(async (tx) => {
      const leadId = await world(tx);
      const before = Date.now();

      await logInteraction(tx, { ...note, leadId, occurredAt: ago(2 * HOUR), createdBy: 'mcp' });

      const row = await interactionRow(tx, leadId);

      expect(row.recordedAt).not.toBeNull();
      expect(row.recordedAt!.getTime()).toBeGreaterThanOrEqual(before);
      expect(row.occurredAt.getTime()).toBeLessThan(before - HOUR);
    }));

  it('does not flag a normal entry, nor one within the tolerance', () =>
    inTx(async (tx) => {
      const leadId = await world(tx);

      await logInteraction(tx, { ...note, leadId, createdBy: 'mcp' });
      await logInteraction(tx, { ...note, leadId, occurredAt: ago(2 * 60_000), createdBy: 'mcp' });

      const rows = await tx.select().from(interactions).where(eq(interactions.leadId, leadId));

      expect(rows).toHaveLength(2);
      expect(rows.every((r) => r.recordedAt === null)).toBe(true);
    }));

  it('never flags an import', () =>
    inTx(async (tx) => {
      const leadId = await world(tx);

      await logInteraction(tx, {
        ...note,
        leadId,
        occurredAt: ago(48 * HOUR),
        createdBy: 'import',
      });

      expect((await interactionRow(tx, leadId)).recordedAt).toBeNull();
    }));

  it('a backdated outbound interaction creates no overdue rule reminder and keeps last contact', () =>
    inTx(async (tx) => {
      const leadId = await world(tx);

      await tx.insert(followupRules).values({
        name: 'Sem resposta',
        trigger: 'interaction_logged',
        interactionDirection: 'outbound',
        cadence: [
          { offsetBusinessDays: 2, time: '09:30', title: 'Follow-up 1' },
          { offsetBusinessDays: 5, time: '09:30', title: 'Follow-up 2' },
          { offsetBusinessDays: 10, time: '09:30', title: 'Follow-up 3' },
        ],
        cancelOn: { inboundInteraction: true },
      });

      const before = Date.now();
      const occurredAt = ago(30 * 24 * HOUR);

      await logInteraction(tx, {
        leadId,
        type: 'whatsapp',
        direction: 'outbound',
        summary: 'Mensagem antiga',
        occurredAt,
        createdBy: 'mcp',
      });

      const rems = await tx.select().from(reminders).where(eq(reminders.leadId, leadId));

      expect(rems).toHaveLength(1);
      expect(rems.every((r) => r.dueAt.getTime() >= before)).toBe(true);
      expect(rems[0]?.title).toBe('Follow-up 3'); // last of the past steps, due now

      const [lead] = await tx.select().from(leads).where(eq(leads.id, leadId));

      expect(lead!.lastContactAt?.getTime()).toBe(occurredAt.getTime());
    }));
});

describe('completeReminder completedAt', () => {
  const open = async (tx: Db): Promise<string> => {
    const leadId = await world(tx);
    const r = await createReminder(tx, { leadId, title: 'Ligar', dueAt: ago(3 * 24 * HOUR) });

    return r.id;
  };
  const row = async (tx: Db, id: string) =>
    (await tx.select().from(reminders).where(eq(reminders.id, id)))[0]!;

  it('without completedAt it completes now and does not flag', () =>
    inTx(async (tx) => {
      const id = await open(tx);
      const before = Date.now();

      await completeReminder(tx, id);

      const r = await row(tx, id);

      expect(r.status).toBe('done');
      expect(r.completedAt!.getTime()).toBeGreaterThanOrEqual(before - 1000);
      expect(r.recordedAt).toBeNull();
    }));

  it('with a past completedAt it stores it and flags the completion', () =>
    inTx(async (tx) => {
      const id = await open(tx);
      const completedAt = ago(24 * HOUR);
      const before = Date.now();

      await completeReminder(tx, id, { completedAt });

      const r = await row(tx, id);

      expect(r.completedAt!.getTime()).toBe(completedAt.getTime());
      expect(r.recordedAt!.getTime()).toBeGreaterThanOrEqual(before);
    }));

  it('a completedAt within the tolerance is not flagged', () =>
    inTx(async (tx) => {
      const id = await open(tx);

      await completeReminder(tx, id, { completedAt: ago(60_000) });

      expect((await row(tx, id)).recordedAt).toBeNull();
    }));

  it('an interaction without its own date takes completedAt', () =>
    inTx(async (tx) => {
      const id = await open(tx);
      const completedAt = ago(24 * HOUR);

      await completeReminder(tx, id, {
        completedAt,
        interaction: { ...note, createdBy: 'user' },
      });

      const [i] = await tx.select().from(interactions);

      expect(i!.occurredAt.getTime()).toBe(completedAt.getTime());
      expect(i!.recordedAt).not.toBeNull();
    }));
});

const ctx = (tx: Db) => ({ db: tx, actor: 'mcp:test' }) as never;
const errorOf = async (fn: () => unknown): Promise<ReturnType<typeof toApiError>> => {
  try {
    await fn();
  } catch (e) {
    return toApiError(e);
  }

  throw new Error('expected an error');
};

describe('MCP / REST ops', () => {
  it('crm_log_interaction stores a past occurredAt and flags it; crm_get_lead returns the marker', () =>
    inTx(async (tx) => {
      const leadId = await world(tx);
      const occurredAt = ago(5 * 24 * HOUR).toISOString();
      const args = logInteractionOp.input.parse({ ...note, leadId, occurredAt });

      await logInteractionOp.run(args as never, ctx(tx));

      const row = await interactionRow(tx, leadId);

      expect(row.occurredAt.toISOString()).toBe(occurredAt);
      expect(row.recordedAt).not.toBeNull();
      expect(row.createdBy).toBe('mcp');

      const full = (await getLeadFull.run(getLeadFull.input.parse({ id: leadId }), ctx(tx))) as {
        interactions: Array<{ recordedAt: unknown }>;
      };

      expect(full.interactions[0]?.recordedAt).not.toBeNull();
    }));

  it('rejects a future occurredAt with validation_error at occurredAt', async () => {
    const e = await errorOf(() =>
      logInteractionOp.input.parse({
        ...note,
        leadId: crypto.randomUUID(),
        occurredAt: new Date(Date.now() + HOUR).toISOString(),
      }),
    );

    expect(e.code).toBe('validation_error');
    expect(e.body().error.details).toEqual([
      expect.objectContaining({ path: 'occurredAt', message: 'Date cannot be in the future' }),
    ]);
  });

  it('crm_complete_reminder: past completedAt is stored and flagged', () =>
    inTx(async (tx) => {
      const leadId = await world(tx);
      const rem = await createReminder(tx, { leadId, title: 'Ligar', dueAt: ago(3 * 24 * HOUR) });
      const completedAt = ago(2 * 24 * HOUR).toISOString();

      await completeReminderOp.run(
        completeReminderOp.input.parse({ id: rem.id, completedAt }) as never,
        ctx(tx),
      );

      const [r] = await tx.select().from(reminders).where(eq(reminders.id, rem.id));

      expect(r!.completedAt!.toISOString()).toBe(completedAt);
      expect(r!.recordedAt).not.toBeNull();
    }));

  it('crm_complete_reminder: future completedAt is a validation_error; closed reminder is a conflict', () =>
    inTx(async (tx) => {
      const leadId = await world(tx);
      const rem = await createReminder(tx, { leadId, title: 'Ligar', dueAt: ago(HOUR) });
      const future = errorOf(() =>
        completeReminderOp.input.parse({
          id: rem.id,
          completedAt: new Date(Date.now() + HOUR).toISOString(),
        }),
      );

      expect((await future).body().error.details).toEqual([
        expect.objectContaining({ path: 'completedAt' }),
      ]);

      await completeReminderOp.run(
        completeReminderOp.input.parse({ id: rem.id }) as never,
        ctx(tx),
      );

      const again = await errorOf(() =>
        completeReminderOp.run(completeReminderOp.input.parse({ id: rem.id }) as never, ctx(tx)),
      );

      expect(again.code).toBe('conflict');
    }));

  it('POST /reminders/:id/complete maps the body to the op, with and without completedAt', () =>
    inTx(async (tx) => {
      const route = routes.find(
        (r) => r.method === 'POST' && r.path === '/reminders/:id/complete',
      )!;

      expect(route.scopes).toEqual(['write']);
      expect(route.op).toBe(completeReminderOp);

      const leadId = await world(tx);
      const a = await createReminder(tx, { leadId, title: 'A', dueAt: ago(HOUR) });
      const b = await createReminder(tx, { leadId, title: 'B', dueAt: ago(HOUR) });
      const completedAt = ago(6 * HOUR).toISOString();
      const req = (id: string, body: unknown) => ({
        params: { id },
        query: new URLSearchParams(),
        body,
        req: new Request('http://localhost'),
      });

      await completeReminderOp.run(
        completeReminderOp.input.parse(route.input!(req(a.id, { completedAt }))) as never,
        ctx(tx),
      );
      await completeReminderOp.run(
        completeReminderOp.input.parse(route.input!(req(b.id, undefined))) as never,
        ctx(tx),
      );

      const [ra] = await tx.select().from(reminders).where(eq(reminders.id, a.id));
      const [rb] = await tx.select().from(reminders).where(eq(reminders.id, b.id));

      expect(ra!.recordedAt).not.toBeNull();
      expect(rb!.recordedAt).toBeNull();
    }));

  it('the prospecting connector does not expose crm_complete_reminder', () => {
    const prospecting = (ALL_OPS as unknown as Op[])
      .filter((o) => 'prospecting' in o && o.prospecting)
      .map((o) => o.name);

    expect(prospecting).not.toContain('crm_complete_reminder');
    expect(prospecting).not.toContain('crm_log_interaction');
  });
});
