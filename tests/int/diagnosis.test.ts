import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { type Db } from '@/lib/db';
import { parseFilters } from '@/lib/leads/filters-server';
import { createDeal, moveDeal } from '@/lib/services/deals';
import { saveDiagnosis } from '@/lib/services/diagnosis';
import { listLeads } from '@/lib/services/lead-list';
import { setDoNotContact } from '@/lib/services/leads';
import { ReminderError } from '@/lib/services/reminders';
import { reminderMessage } from '@/lib/validation/reminder-message';

import { inTx, schema } from './db';

const { auditLog, dealStages, deals, interactions, leads, niches, regions, reminders } = schema;

const STAGES = [
  ['to_diagnose', 'A diagnosticar', 1, 'to_contact'],
  ['to_contact', 'A abordar', 2, 'to_contact'],
  ['contacted', 'Abordado', 3, 'contacted'],
  ['won', 'Ganho', 4, 'client'],
  ['lost', 'Perdido', 5, 'lost'],
] as const;

async function world(tx: Db, names: string[] = ['Lead 1']) {
  const [niche] = await tx.insert(niches).values({ name: 'N', ticket: 'high' }).returning();
  const [region] = await tx
    .insert(regions)
    .values({ state: 'PR', city: 'Curitiba', label: 'PR - Curitiba' })
    .returning();

  await tx.insert(dealStages).values(
    STAGES.map(([key, name, sort, leadStatus]) => ({
      color: 'stage-1',
      defaultProbability: 10,
      isLost: key === 'lost',
      isWon: key === 'won',
      key,
      leadStatus,
      name,
      sort,
    })),
  );

  return tx
    .insert(leads)
    .values(
      names.map((name) => ({
        name,
        nameNormalized: name.toLowerCase(),
        nicheId: niche!.id,
        regionId: region!.id,
      })),
    )
    .returning();
}

const stageKey = async (tx: Db, dealId: string): Promise<string> => {
  const [r] = await tx
    .select({ key: dealStages.key })
    .from(deals)
    .innerJoin(dealStages, eq(dealStages.id, deals.stageId))
    .where(eq(deals.id, dealId));

  return r!.key;
};

describe('saveDiagnosis', () => {
  it('saves the fields, records the note and moves "A diagnosticar" to "A abordar"', () =>
    inTx(async (tx) => {
      const [lead] = await world(tx);
      const deal = await createDeal(tx, { leadId: lead!.id, source: 'ui' });
      const r = await saveDiagnosis(tx, {
        actor: 'mcp:teste',
        advance: true,
        diagnosis: 'Site sem HTTPS; Instagram ativo.',
        leadId: lead!.id,
        syncLeadStatus: true,
        values: {
          complaints: 'Demora no retorno',
          instagramActive: true,
          ownerRepliesReviews: false,
        },
      });

      expect(r.lead).toMatchObject({
        complaints: 'Demora no retorno',
        contactStatus: 'to_contact',
        instagramActive: true,
        ownerRepliesReviews: false,
      });
      expect(r.dealMoved).toMatchObject({ dealId: deal.id, moved: true });
      expect(await stageKey(tx, deal.id)).toBe('to_contact');

      const [note] = await tx.select().from(interactions).where(eq(interactions.leadId, lead!.id));

      expect(note).toMatchObject({
        body: 'Site sem HTTPS; Instagram ativo.',
        direction: 'internal',
        id: r.interactionId,
        type: 'note',
      });
    }));

  it('with advance false, it does not move the deal', () =>
    inTx(async (tx) => {
      const [lead] = await world(tx);
      const deal = await createDeal(tx, { leadId: lead!.id, source: 'ui' });

      await tx.update(leads).set({ contactStatus: 'new' }).where(eq(leads.id, lead!.id));

      const r = await saveDiagnosis(tx, {
        actor: 'mcp:teste',
        advance: false,
        syncLeadStatus: false,
        leadId: lead!.id,
        values: { pitch: 'Novo argumento' },
      });

      expect(r.dealMoved).toMatchObject({ moved: false, suggested: true });
      expect(r.leadStatus).toEqual({
        applied: null,
        proposed: { from: 'new', to: 'to_contact' },
      });
      expect(r.lead.contactStatus).toBe('new');
      expect(r.interactionId).toBeNull();
      expect(await stageKey(tx, deal.id)).toBe('to_diagnose');
    }));

  it('with advance and without syncLeadStatus, it moves the deal and leaves the status', () =>
    inTx(async (tx) => {
      const [lead] = await world(tx);
      const deal = await createDeal(tx, { leadId: lead!.id, source: 'ui' });

      await tx.update(leads).set({ contactStatus: 'new' }).where(eq(leads.id, lead!.id));

      const r = await saveDiagnosis(tx, {
        actor: 'mcp:teste',
        advance: true,
        leadId: lead!.id,
        syncLeadStatus: false,
        values: {},
      });

      expect(r.dealMoved).toMatchObject({ moved: true, suggested: false });
      expect(r.leadStatus.applied).toBeNull();
      expect(r.leadStatus.proposed).toEqual({ from: 'new', to: 'to_contact' });
      expect(r.lead.contactStatus).toBe('new');
      expect(await stageKey(tx, deal.id)).toBe('to_contact');
    }));

  it('only moves what is in "A diagnosticar" and explains when it does not move', () =>
    inTx(async (tx) => {
      const [a, b] = await world(tx, ['Lead A', 'Lead B']);
      const deal = await createDeal(tx, { leadId: a!.id, source: 'ui' });
      const stages = await tx.select().from(dealStages);
      const contacted = stages.find((s) => s.key === 'contacted')!;

      await moveDeal(tx, { dealId: deal.id, stageId: contacted.id });

      const adv = await saveDiagnosis(tx, {
        actor: 'mcp:teste',
        advance: true,
        leadId: a!.id,
        syncLeadStatus: true,
        values: {},
      });

      expect(adv.dealMoved).toMatchObject({
        moved: false,
        reason: expect.stringContaining('contacted'),
      });
      expect(await stageKey(tx, deal.id)).toBe('contacted');

      const none = await saveDiagnosis(tx, {
        actor: 'mcp:teste',
        advance: true,
        leadId: b!.id,
        syncLeadStatus: true,
        values: {},
      });

      expect(none.dealMoved).toMatchObject({
        moved: false,
        reason: expect.stringContaining('negociação'),
      });
    }));
});

describe('search by priority and session link', () => {
  it('filters and sorts by the lowest priority', () =>
    inTx(async (tx) => {
      const [a, b, c] = await world(tx, ['Aaa', 'Bbb', 'Ccc']);

      await tx
        .update(leads)
        .set({ priority: 5, sessionUrl: 'https://claude.ai/x' })
        .where(eq(leads.id, a!.id));
      await tx.update(leads).set({ priority: 2 }).where(eq(leads.id, b!.id));

      const base = parseFilters({});
      const top = await listLeads(tx, { ...base, dir: 'asc', hasPriority: true, sort: 'priority' });

      expect(top.rows.map((r) => r.name)).toEqual(['Bbb', 'Aaa']);
      expect(top.rows.find((r) => r.name === 'Aaa')?.sessionUrl).toBe('https://claude.ai/x');

      const pending = await listLeads(tx, {
        ...base,
        dir: 'asc',
        hasPriority: true,
        hasSession: false,
        sort: 'priority',
      });

      expect(pending.rows.map((r) => r.name)).toEqual(['Bbb']);

      const noPrio = await listLeads(tx, { ...base, hasPriority: false });

      expect(noPrio.rows.map((r) => r.id)).toEqual([c!.id]);
    }));

  describe('approaches', () => {
    const approaches = (dealId?: string) => [
      {
        dueAt: new Date('2030-01-10T15:00:00Z'),
        title: 'Mensagem 1',
        dealId,
        message: reminderMessage.parse({ channel: 'whatsapp', body: 'Oi' }),
      },
      {
        dueAt: new Date('2030-01-15T12:00:00Z'),
        title: 'Mensagem 2',
        message: reminderMessage.parse({ channel: 'email', body: 'Olá', subject: 'Assunto' }),
      },
      { dueAt: new Date('2030-01-22T12:00:00Z'), title: 'Mensagem 3' },
    ];
    const input = (leadId: string, over: object = {}) => ({
      actor: 'mcp:teste',
      advance: false,
      leadId,
      syncLeadStatus: false,
      values: { pitch: 'Argumento' },
      ...over,
    });

    it('creates the three reminders atomically as source mcp and audits the count', () =>
      inTx(async (tx) => {
        const [lead] = await world(tx);
        const deal = await createDeal(tx, { leadId: lead!.id, source: 'ui' });
        const r = await saveDiagnosis(tx, input(lead!.id, { approaches: approaches(deal.id) }));
        const rows = await tx
          .select()
          .from(reminders)
          .where(eq(reminders.leadId, lead!.id))
          .orderBy(reminders.dueAt);

        expect(rows.map((x) => x.title)).toEqual(['Mensagem 1', 'Mensagem 2', 'Mensagem 3']);
        expect(rows.every((x) => x.source === 'mcp' && x.status === 'open')).toBe(true);
        expect(rows[0]).toMatchObject({ dealId: deal.id, messageChannel: 'whatsapp' });
        // the ones without an explicit deal follow the open deal (snoozing it moves them)
        expect(rows.map((x) => x.dealId)).toEqual([deal.id, deal.id, deal.id]);
        expect(rows[1]).toMatchObject({ messageChannel: 'email', messageSubject: 'Assunto' });
        expect(rows[2]?.messageChannel).toBeNull();
        expect(r.reminders.map((x) => x.id)).toEqual(rows.map((x) => x.id));

        const [log] = await tx
          .select()
          .from(auditLog)
          .where(and(eq(auditLog.entityId, lead!.id), eq(auditLog.action, 'save_diagnosis')));

        expect(log?.diff).toMatchObject({ reminders: 3 });

        const created = await tx.select().from(auditLog).where(eq(auditLog.entity, 'reminder'));

        expect(created).toHaveLength(3);
      }));

    it('a failing approach (deal of another lead) rolls back the lead patch, the note and the reminders', () =>
      inTx(async (tx) => {
        const [a, b] = await world(tx, ['Lead A', 'Lead B']);
        const foreign = await createDeal(tx, { leadId: b!.id, source: 'ui' });
        const err = await saveDiagnosis(
          tx,
          input(a!.id, {
            diagnosis: 'Nota',
            // the foreign deal sits on the last item: two reminders are already inserted when it fails
            approaches: [...approaches().slice(0, 2), { ...approaches()[2]!, dealId: foreign.id }],
          }),
        ).catch((e: unknown) => e);

        expect(err).toBeInstanceOf(ReminderError);
        expect(err).toMatchObject({ code: 'NOT_FOUND' });
        expect((await tx.select().from(reminders)).length).toBe(0);
        expect((await tx.select().from(interactions)).length).toBe(0);
        expect((await tx.select().from(auditLog)).length).toBe(0);

        const [row] = await tx.select().from(leads).where(eq(leads.id, a!.id));

        expect(row?.pitch).toBeNull();
      }));

    it('rejects a do-not-contact lead and writes nothing', () =>
      inTx(async (tx) => {
        const [lead] = await world(tx);

        await setDoNotContact(tx, lead!.id, { reason: 'pediu', optOut: false });

        const notes = (await tx.select().from(interactions)).length;

        const err = await saveDiagnosis(
          tx,
          input(lead!.id, { diagnosis: 'Nota', approaches: approaches() }),
        ).catch((e: unknown) => e);

        expect(err).toMatchObject({ code: 'DO_NOT_CONTACT' });
        expect((await tx.select().from(reminders)).length).toBe(0);
        // marking it "Não contatar" logged its own interaction; the diagnosis note is gone
        expect((await tx.select().from(interactions)).length).toBe(notes);
      }));

    it('keeps an explicit null deal and works without an open deal', () =>
      inTx(async (tx) => {
        const [lead] = await world(tx);

        await saveDiagnosis(tx, input(lead!.id, { approaches: approaches() }));

        const none = await tx.select().from(reminders).where(eq(reminders.leadId, lead!.id));

        expect(none.map((x) => x.dealId)).toEqual([null, null, null]);

        await createDeal(tx, { leadId: lead!.id, source: 'ui' });
        await saveDiagnosis(
          tx,
          input(lead!.id, {
            approaches: [{ dueAt: new Date('2030-02-01T12:00:00Z'), title: 'Solta', dealId: null }],
          }),
        );

        const [solta] = await tx.select().from(reminders).where(eq(reminders.title, 'Solta'));

        expect(solta?.dealId).toBeNull();
      }));

    it('without approaches it behaves as before', () =>
      inTx(async (tx) => {
        const [lead] = await world(tx);
        const r = await saveDiagnosis(tx, input(lead!.id));

        expect(r.reminders).toEqual([]);
        expect((await tx.select().from(reminders)).length).toBe(0);
      }));
  });
});
