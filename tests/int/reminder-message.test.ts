import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { toApiError } from '@/lib/api/errors';
import {
  createReminderOp,
  getLeadFull,
  listRemindersOp,
  saveDiagnosisOp,
  updateReminderOp,
} from '@/lib/api/ops';
import { type Db } from '@/lib/db';
import { createDeal } from '@/lib/services/deals';
import {
  completeReminder,
  createReminder,
  nextMessageByLead,
  updateReminder,
} from '@/lib/services/reminders';
import { reminderMessage } from '@/lib/validation/reminder-message';

import { inTx, schema } from './db';

const { auditLog, dealStages, leads, niches, regions, reminders } = schema;

const AT = '2030-01-10T12:00:00-03:00';
const ctx = (tx: Db) => ({ db: tx, actor: 'mcp:t' });
const msg = (m: unknown) => reminderMessage.parse(m);

async function world(tx: Db) {
  const [niche] = await tx.insert(niches).values({ name: 'N', ticket: 'high' }).returning();
  const [region] = await tx
    .insert(regions)
    .values({ state: 'PR', city: 'Curitiba', label: 'PR - Curitiba' })
    .returning();

  worlds.set(tx, { nicheId: niche!.id, regionId: region!.id });

  return addLead(tx, 'Lead 1');
}
const worlds = new WeakMap<Db, { nicheId: number; regionId: number }>();

async function addLead(tx: Db, name: string, extra: Partial<typeof leads.$inferInsert> = {}) {
  const w = worlds.get(tx)!;
  const [lead] = await tx
    .insert(leads)
    .values({
      name,
      nameNormalized: name.toLowerCase(),
      nicheId: w.nicheId,
      regionId: w.regionId,
      phone: '(41) 99999-0000', // the lead update derives phoneE164 from it
      phoneE164: '+5541999990000',
      email: 'lead@clinica.example',
      ...extra,
    })
    .returning();

  return lead!;
}

describe('reminder message (service)', () => {
  it('creates a reminder with an e-mail message', () =>
    inTx(async (tx) => {
      const lead = await world(tx);
      const r = await createReminder(tx, {
        leadId: lead.id,
        title: 'Mensagem 1',
        dueAt: new Date(AT),
        message: msg({ channel: 'email', body: 'Olá', subject: 'Assunto', bcc: 'a@x.com' }),
      });

      expect(r).toMatchObject({
        messageChannel: 'email',
        messageBody: 'Olá',
        messageSubject: 'Assunto',
        messageBcc: 'a@x.com',
      });
    }));

  it('a reminder without a message has the four columns null', () =>
    inTx(async (tx) => {
      const lead = await world(tx);
      const r = await createReminder(tx, { leadId: lead.id, title: 'x', dueAt: new Date(AT) });

      expect([r.messageChannel, r.messageBody, r.messageSubject, r.messageBcc]).toEqual([
        null,
        null,
        null,
        null,
      ]);
    }));

  it('update to WhatsApp clears subject and bcc and resets the sync', () =>
    inTx(async (tx) => {
      const lead = await world(tx);
      const r = await createReminder(tx, {
        leadId: lead.id,
        title: 'x',
        dueAt: new Date(AT),
        message: msg({ channel: 'email', body: 'Olá', subject: 'S', bcc: 'a@x.com' }),
      });

      await tx.update(reminders).set({ syncStatus: 'synced' }).where(eq(reminders.id, r.id));

      const u = await updateReminder(tx, r.id, {
        message: msg({ channel: 'whatsapp', body: 'Oi', subject: 'S', bcc: 'a@x.com' }),
      });

      expect(u).toMatchObject({
        messageChannel: 'whatsapp',
        messageBody: 'Oi',
        messageSubject: null,
        messageBcc: null,
        syncStatus: 'pending',
      });
    }));

  it('null clears the message and undefined keeps it', () =>
    inTx(async (tx) => {
      const lead = await world(tx);
      const r = await createReminder(tx, {
        leadId: lead.id,
        title: 'x',
        dueAt: new Date(AT),
        message: msg({ channel: 'whatsapp', body: 'Oi' }),
      });
      const kept = await updateReminder(tx, r.id, { title: 'y' });

      expect(kept).toMatchObject({ title: 'y', messageChannel: 'whatsapp', messageBody: 'Oi' });

      const cleared = await updateReminder(tx, r.id, { message: null });

      expect(cleared).toMatchObject({ messageChannel: null, messageBody: null });
    }));

  it('the CHECK constraints reject a body without a channel and a subject on WhatsApp', () =>
    inTx(async (tx) => {
      const lead = await world(tx);
      const base = { leadId: lead.id, title: 'x', dueAt: new Date(AT) };

      await expect(
        tx.transaction((t) => t.insert(reminders).values({ ...base, messageBody: 'sem canal' })),
      ).rejects.toThrow();
      await expect(
        tx.transaction((t) =>
          t
            .insert(reminders)
            .values({ ...base, messageChannel: 'whatsapp', messageBody: 'x', messageSubject: 's' }),
        ),
      ).rejects.toThrow();
      await expect(
        tx.transaction((t) => t.insert(reminders).values({ ...base, messageChannel: 'other' })),
      ).rejects.toThrow();
    }));

  it('the CHECK also rejects a subject or BCC with no channel at all', () =>
    inTx(async (tx) => {
      const lead = await world(tx);
      const base = { leadId: lead.id, title: 'x', dueAt: new Date(AT) };

      await expect(
        tx.transaction((t) => t.insert(reminders).values({ ...base, messageSubject: 'órfão' })),
      ).rejects.toThrow();
      await expect(
        tx.transaction((t) => t.insert(reminders).values({ ...base, messageBcc: 'a@x.com' })),
      ).rejects.toThrow();
    }));

  it("createReminder rejects a deal of another lead and accepts the lead's own", () =>
    inTx(async (tx) => {
      const a = await world(tx);
      const b = await addLead(tx, 'Lead 2');

      await tx.insert(dealStages).values({
        key: 'to_diagnose',
        name: 'A diagnosticar',
        sort: 1,
        leadStatus: 'to_contact',
        color: 'stage-1',
        defaultProbability: 10,
      });

      const deal = await createDeal(tx, { leadId: b.id, source: 'ui' });
      const base = { title: 'x', dueAt: new Date(AT) };

      await expect(
        createReminder(tx, { ...base, leadId: a.id, dealId: deal.id }),
      ).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
      expect(await createReminder(tx, { ...base, leadId: b.id, dealId: deal.id })).toMatchObject({
        dealId: deal.id,
        leadId: b.id,
      });
    }));

  it('nextMessageByLead returns the earliest open reminder with a WhatsApp or e-mail message', () =>
    inTx(async (tx) => {
      const lead = await world(tx);
      const mk = (title: string, at: string, m?: unknown) =>
        createReminder(tx, {
          leadId: lead.id,
          title,
          dueAt: new Date(at),
          message: m ? msg(m) : undefined,
        });

      await mk('sem', '2030-01-01T12:00:00Z');
      await mk('outro', '2030-01-02T12:00:00Z', { channel: 'other', body: 'copiar' });

      const later = await mk('depois', '2030-01-05T12:00:00Z', { channel: 'email', body: 'B' });
      const first = await mk('primeiro', '2030-01-03T12:00:00Z', {
        channel: 'whatsapp',
        body: 'A',
      });

      expect((await nextMessageByLead(tx, [lead.id])).get(lead.id)).toMatchObject({ body: 'A' });

      await completeReminder(tx, first.id);

      expect((await nextMessageByLead(tx, [lead.id])).get(lead.id)).toMatchObject({
        channel: 'email',
        body: later.messageBody,
      });
      expect(await nextMessageByLead(tx, [])).toEqual(new Map());
    }));
});

describe('reminder message (ops)', () => {
  it('crm_create_reminder returns waLink or mailtoLink and null when the contact is missing', () =>
    inTx(async (tx) => {
      const lead = await world(tx);
      const bare = await addLead(tx, 'Sem contato', { phone: null, phoneE164: null, email: null });
      const run = async (leadId: string, message?: unknown) =>
        (await createReminderOp.run(
          createReminderOp.input.parse({ leadId, title: 'Mensagem', dueAt: AT, message }),
          ctx(tx),
        )) as { mailtoLink: null | string; messageChannel: null | string; waLink: null | string };

      expect(await run(lead.id, { channel: 'whatsapp', body: 'Olá mundo' })).toMatchObject({
        messageChannel: 'whatsapp',
        waLink: 'https://wa.me/5541999990000?text=Ol%C3%A1%20mundo',
        mailtoLink: null,
      });
      expect(
        await run(lead.id, { channel: 'email', body: 'Oi', subject: 'S', bcc: 'a@x.com; B@y.com' }),
      ).toMatchObject({
        waLink: null,
        mailtoLink: 'mailto:lead%40clinica.example?subject=S&bcc=a%40x.com,b%40y.com&body=Oi',
      });
      expect(await run(lead.id, { channel: 'other', body: 'Copiar' })).toMatchObject({
        waLink: null,
        mailtoLink: null,
      });
      expect(await run(bare.id, { channel: 'whatsapp', body: 'Oi' })).toMatchObject({
        waLink: null,
      });
      expect(await run(bare.id, { channel: 'email', body: 'Oi' })).toMatchObject({
        mailtoLink: null,
      });
      expect(await run(lead.id)).toMatchObject({
        messageChannel: null,
        waLink: null,
        mailtoLink: null,
      });
    }));

  it('crm_create_reminder rejects a deal of another lead', () =>
    inTx(async (tx) => {
      const a = await world(tx);
      const b = await addLead(tx, 'Lead 2');

      await tx.insert(dealStages).values({
        key: 'to_diagnose',
        name: 'A diagnosticar',
        sort: 1,
        leadStatus: 'to_contact',
        color: 'stage-1',
        defaultProbability: 10,
      });

      const deal = await createDeal(tx, { leadId: b.id, source: 'ui' });
      const err = await createReminderOp
        .run(
          createReminderOp.input.parse({ leadId: a.id, dealId: deal.id, title: 'x', dueAt: AT }),
          ctx(tx),
        )
        .catch((e: unknown) => toApiError(e));

      expect(err).toMatchObject({ code: 'not_found' });
    }));

  it('crm_update_reminder edits, clears and reports conflict/not_found/validation', () =>
    inTx(async (tx) => {
      const lead = await world(tx);
      const created = (await createReminderOp.run(
        createReminderOp.input.parse({
          leadId: lead.id,
          title: 'Mensagem 1',
          dueAt: AT,
          message: { channel: 'whatsapp', body: 'Oi' },
        }),
        ctx(tx),
      )) as { id: string };
      const update = (args: unknown) =>
        updateReminderOp.run(updateReminderOp.input.parse(args), ctx(tx));

      expect(await update({ id: created.id, title: 'Novo' })).toMatchObject({
        title: 'Novo',
        messageBody: 'Oi',
        waLink: 'https://wa.me/5541999990000?text=Oi',
      });
      expect(
        await update({
          id: created.id,
          message: { channel: 'email', body: 'E', subject: 'S' },
        }),
      ).toMatchObject({
        messageChannel: 'email',
        waLink: null,
        mailtoLink: expect.stringContaining('mailto:'),
      });
      expect(await update({ id: created.id, message: null })).toMatchObject({
        messageChannel: null,
        waLink: null,
        mailtoLink: null,
      });

      const [audit] = await tx
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.entityId, created.id), eq(auditLog.action, 'update')));

      expect(audit).toBeDefined();

      expect(updateReminderOp.input.safeParse({ id: created.id }).success).toBe(false);
      expect(
        await update({ id: '00000000-0000-4000-8000-000000000000', title: 'x' }).catch(
          (e: unknown) => toApiError(e),
        ),
      ).toMatchObject({ code: 'not_found' });

      await completeReminderOpen(tx, created.id);

      expect(
        await update({ id: created.id, title: 'x' }).catch((e: unknown) => toApiError(e)),
      ).toMatchObject({
        code: 'conflict',
      });
    }));

  it('crm_list_reminders and crm_get_lead carry the message and the links', () =>
    inTx(async (tx) => {
      const lead = await world(tx);

      await createReminder(tx, {
        leadId: lead.id,
        title: 'Vencido',
        dueAt: new Date(Date.now() - 3_600_000),
        message: msg({ channel: 'whatsapp', body: 'Oi' }),
      });

      const listed = (await listRemindersOp.run(
        listRemindersOp.input.parse({ range: 'overdue' }),
        ctx(tx),
      )) as { items: Array<Record<string, unknown>> };

      expect(listed.items[0]).toMatchObject({
        messageChannel: 'whatsapp',
        messageBody: 'Oi',
        waLink: 'https://wa.me/5541999990000?text=Oi',
        mailtoLink: null,
      });

      const full = (await getLeadFull.run(getLeadFull.input.parse({ id: lead.id }), ctx(tx))) as {
        reminders: Array<Record<string, unknown>>;
      };

      expect(full.reminders[0]).toMatchObject({
        messageChannel: 'whatsapp',
        waLink: 'https://wa.me/5541999990000?text=Oi',
      });
    }));

  it('crm_save_diagnosis with approaches returns the reminders with their links', () =>
    inTx(async (tx) => {
      const lead = await world(tx);
      const r = (await saveDiagnosisOp.run(
        saveDiagnosisOp.input.parse({
          id: lead.id,
          patch: {},
          approaches: [
            { dueAt: AT, title: 'Mensagem 1', message: { channel: 'whatsapp', body: 'Oi' } },
            {
              dueAt: '2030-01-14T09:00:00-03:00',
              title: 'Mensagem 2',
              message: { channel: 'email', body: 'E', subject: 'S' },
            },
          ],
        }),
        ctx(tx),
      )) as { reminders: Array<Record<string, unknown>> };

      expect(r.reminders).toHaveLength(2);
      expect(r.reminders[0]).toMatchObject({ waLink: expect.stringContaining('wa.me') });
      expect(r.reminders[1]).toMatchObject({ mailtoLink: expect.stringContaining('mailto:') });
    }));
});

const completeReminderOpen = (tx: Db, id: string) => completeReminder(tx, id);
