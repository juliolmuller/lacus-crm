import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';

import { type Db, schema } from '@/lib/db';
import { interactionTypes, outcomeLabel } from '@/lib/leads/labels';
import { cadence, cancelOn } from '@/lib/validation/followups';
import {
  parseSetting,
  settingDefaults,
  type SettingKey,
  settingSchemas,
} from '@/lib/validation/settings';

const { settings, followupRules, messageTemplates } = schema;

export async function getSetting<K extends SettingKey>(db: Db, key: K) {
  const [row] = await db.select().from(settings).where(eq(settings.key, key));

  return parseSetting(key, row?.value ?? settingDefaults[key]);
}

/**
 * Validates with the key's Zod schema and writes (upsert).
 */
export async function saveSetting<K extends SettingKey>(
  db: Db,
  key: K,
  value: unknown,
): Promise<void> {
  const parsed = settingSchemas[key].parse(value);

  await db
    .insert(settings)
    .values({ key, value: parsed })
    .onConflictDoUpdate({ target: settings.key, set: { value: parsed } });
}

export const ruleInput = z.object({
  name: z.string().trim().min(2, 'Dê um nome à regra'),
  active: z.boolean(),
  trigger: z.enum(['deal_created', 'deal_stage_entered', 'interaction_logged']),
  stageId: z.number().int().nullable(),
  interactionOutcome: z.enum(Object.keys(outcomeLabel) as [string, ...string[]]).nullable(),
  interactionDirection: z.enum(['outbound', 'inbound', 'internal']).nullable(),
  interactionType: z.enum([...interactionTypes, 'system']).nullable(),
  cadence,
  cancelOn,
});
export type RuleInput = z.infer<typeof ruleInput>;

export const listRules = (db: Db) =>
  db.select().from(followupRules).orderBy(asc(followupRules.sort), asc(followupRules.id));

export async function saveRule(db: Db, id: null | number, input: RuleInput): Promise<void> {
  // stage triggers do not use interaction filters, and vice versa
  const v =
    input.trigger === 'interaction_logged'
      ? { ...input, stageId: null }
      : { ...input, interactionOutcome: null, interactionDirection: null, interactionType: null };
  const values = {
    ...v,
    interactionOutcome:
      v.interactionOutcome as (typeof followupRules.$inferInsert)['interactionOutcome'],
  };

  if (id) await db.update(followupRules).set(values).where(eq(followupRules.id, id));
  else {
    const rows = await listRules(db);

    await db.insert(followupRules).values({ ...values, sort: (rows.at(-1)?.sort ?? 0) + 1 });
  }
}

export const deleteRule = async (db: Db, id: number): Promise<void> => {
  await db.delete(followupRules).where(eq(followupRules.id, id)); // reminders stay (rule_id becomes null)
};

export const templateInput = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{1,40}$/, 'Chave: letras minúsculas, números e _'),
  name: z.string().trim().min(2, 'Dê um nome ao modelo'),
  channel: z.enum(['whatsapp', 'email', 'instagram']),
  body: z.string().trim().min(5, 'Escreva a mensagem'),
  active: z.boolean(),
});
export type TemplateInput = z.infer<typeof templateInput>;

export const listTemplates = (db: Db) =>
  db.select().from(messageTemplates).orderBy(asc(messageTemplates.id));

export async function saveTemplate(db: Db, id: null | number, input: TemplateInput): Promise<void> {
  if (id) {
    // the key identifies the template in the rules: it does not change
    const set = {
      name: input.name,
      channel: input.channel,
      body: input.body,
      active: input.active,
    };

    await db.update(messageTemplates).set(set).where(eq(messageTemplates.id, id));
  } else await db.insert(messageTemplates).values(input);
}

export const deleteTemplate = async (db: Db, id: number): Promise<void> => {
  await db.delete(messageTemplates).where(eq(messageTemplates.id, id));
};
