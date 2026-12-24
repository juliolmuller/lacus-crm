import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import { z } from 'zod';

import { type Scope } from '@/lib/auth/mcp-resources';
import { toPeriod } from '@/lib/dashboard/filters';
import { type Db, schema } from '@/lib/db';
import { snoozePresets } from '@/lib/followups/snooze';
import { renderTemplate, templateValues } from '@/lib/followups/templates';
import { type InteractionEffects } from '@/lib/funnel/status-sync';
import { historyDate } from '@/lib/history-date';
import { parseFilters } from '@/lib/leads/filters-server';
import {
  contactStatuses,
  interactionTypes,
  leadOrigins,
  websiteStatuses,
} from '@/lib/leads/labels';
import { messageLinks, whatsappUrl } from '@/lib/leads/links';
import { logUsage, usageToday } from '@/lib/services/api-usage';
import { audit } from '@/lib/services/audit';
import { getCatalog } from '@/lib/services/catalog';
import { getDashboard } from '@/lib/services/dashboard';
import { snoozeDeal, unsnoozeDeal } from '@/lib/services/deal-snooze';
import {
  createDeal,
  lockDeal,
  loseDeal,
  moveDeal,
  updateDeal,
  winDeal,
} from '@/lib/services/deals';
import { saveDiagnosis } from '@/lib/services/diagnosis';
import { getSetting } from '@/lib/services/followup-settings';
import { logInteraction } from '@/lib/services/interactions';
import { listLeads } from '@/lib/services/lead-list';
import { getLead, type LeadValues, setDoNotContact, updateLead } from '@/lib/services/leads';
import { claimNext, completeItem } from '@/lib/services/queue';
import {
  completeReminder,
  createReminder,
  listReminders,
  snoozeReminder,
  updateReminder,
} from '@/lib/services/reminders';
import { upsertLeads } from '@/lib/services/upsert-leads';
import { dealValueInput, toDealValue } from '@/lib/validation/deal-value';
import { reminderMessage } from '@/lib/validation/reminder-message';
import { upsertInput } from '@/lib/validation/upsert';

import { ApiError } from './errors';

const { leads, deals, dealStages, interactions, reminders, messageTemplates, niches, regions } =
  schema;

export interface OpCtx {
  actor: string;
  db: Db;
}

/**
 * A business operation: serves as an MCP tool and a REST endpoint (thin
 * adapters).
 */
export interface Op<S extends z.ZodType = z.ZodType> {
  description: string;
  input: S;
  /**
   * MCP tool name.
   */
  name: string;
  /**
   * Also exposed on `/api/mcp/prospecting`
   */
  prospecting?: boolean;
  run: (args: z.infer<S>, ctx: OpCtx) => Promise<unknown>;
  /**
   * One of these scopes is enough (`write` covers `read`)
   */
  scopes: Scope[];
}
const op = <S extends z.ZodType>(o: Op<S>): Op<S> => o;

const id = z.uuid();
/**
 * ISO 8601 with time zone; plain text for the MCP JSON Schema.
 */
const when = z.iso.datetime({ offset: true });
const limit = z.number().int().min(1).max(50).default(50);
const cursor = z.string().optional().describe('`nextCursor` from the previous page');

/**
 * Offset cursor for already loaded lists (reminders, niches, regions).
 */
const page = <T>(
  rows: T[],
  cur: string | undefined,
  lim: number,
): { items: T[]; nextCursor: null | string } => {
  const from = cur ? Number(Buffer.from(cur, 'base64url').toString()) || 0 : 0;
  const items = rows.slice(from, from + lim);
  const next =
    from + lim < rows.length ? Buffer.from(String(from + lim)).toString('base64url') : null;

  return { items, nextCursor: next };
};

const messageInput = reminderMessage
  .nullable()
  .optional()
  .describe(
    'Ready-to-send message for the lead; null clears it. Never sent automatically: the CRM only builds a wa.me or mailto: link.',
  );

const found = <T>(v: null | T | undefined, what = 'Lead'): T => {
  if (!v) throw new ApiError('not_found', `${what} not found`);

  return v;
};

// ---------- leitura ----------
export const searchLeads = op({
  name: 'crm_search_leads',
  description:
    'Searches leads by text, status, niche, region, score, open deal, origin, priority (Top leads) or session link (up to 50, with a cursor). Each item carries origin, priority and sessionUrl.',
  scopes: ['read'],
  input: z.object({
    query: z.string().optional(),
    status: z.array(z.enum(contactStatuses as [string, ...string[]])).optional(),
    nicheId: z.number().int().optional(),
    regionLabel: z.string().optional(),
    minScore: z.number().int().optional(),
    hasOpenDeal: z.boolean().optional(),
    origin: z.enum(leadOrigins).optional().describe('Only leads with this origin'),
    hasPriority: z
      .boolean()
      .optional()
      .describe('true: only leads from the "Top leads" list (with a priority)'),
    hasSessionUrl: z
      .boolean()
      .optional()
      .describe('false: only leads without a session link (not diagnosed yet)'),
    sort: z
      .enum(['score', 'priority'])
      .default('score')
      .describe('score: highest first; priority: lowest first (use with hasPriority: true)'),
    limit,
    cursor,
  }),
  async run(a, { db }) {
    let region: null | number = null;

    if (a.regionLabel) {
      const [r] = await db
        .select({ id: regions.id })
        .from(regions)
        .where(eq(regions.label, a.regionLabel));

      if (!r) return { items: [], nextCursor: null };

      region = r.id;
    }

    const f = {
      ...parseFilters({}),
      q: a.query ?? '',
      status: (a.status ?? []) as Array<(typeof contactStatuses)[number]>,
      niche: a.nicheId ?? null,
      region,
      origin: a.origin ?? null,
      smin: a.minScore ?? null,
      deal:
        a.hasOpenDeal === undefined ? null : a.hasOpenDeal ? ('open' as const) : ('none' as const),
      sort: a.sort,
      dir: a.sort === 'priority' ? ('asc' as const) : ('desc' as const),
      hasPriority: a.hasPriority,
      hasSession: a.hasSessionUrl,
    };
    const { rows, nextCursor } = await listLeads(db, f, a.cursor, a.limit);

    return {
      items: rows.map((r) => ({ ...r, sortValue: undefined })),
      nextCursor,
    };
  },
});

export const getLeadFull = op({
  name: 'crm_get_lead',
  description:
    'Full lead, open deal, last 20 interactions and open reminders. Provide `id` or `placeId`.',
  scopes: ['read'],
  input: z
    .object({ id: id.optional(), placeId: z.string().optional() })
    .refine((v) => v.id || v.placeId, {
      message: 'Provide id or placeId',
    }),
  async run(a, { db }) {
    const leadId =
      a.id
      ?? (await db.select({ id: leads.id }).from(leads).where(eq(leads.placeId, a.placeId!)))[0]
        ?.id;
    const base = found(leadId ? await getLead(db, leadId) : null);
    const [openDeal, recent, open] = await Promise.all([
      db
        .select({ deal: deals, stage: dealStages.key })
        .from(deals)
        .innerJoin(dealStages, eq(dealStages.id, deals.stageId))
        .where(and(eq(deals.leadId, base.lead.id), eq(deals.status, 'open'))),
      db
        .select()
        .from(interactions)
        .where(eq(interactions.leadId, base.lead.id))
        .orderBy(desc(interactions.occurredAt))
        .limit(20),
      db
        .select()
        .from(reminders)
        .where(and(eq(reminders.leadId, base.lead.id), eq(reminders.status, 'open')))
        .orderBy(asc(reminders.dueAt)),
    ]);

    return {
      lead: base.lead,
      niche: base.niche.name,
      region: base.region.label,
      openDeal: openDeal[0] ? { ...openDeal[0].deal, stageKey: openDeal[0].stage } : null,
      interactions: recent,
      reminders: open.map((r) => ({
        ...r,
        ...messageLinks(r, { phoneE164: base.lead.phoneE164, email: base.lead.email }),
      })),
    };
  },
});

export const listRemindersOp = op({
  name: 'crm_list_reminders',
  description:
    'Open reminders: overdue, due today or in the next 7 days. Each carries its ready-to-send message (messageChannel, messageBody, messageSubject, messageBcc) and the computed waLink / mailtoLink (null when there is no message or the lead lacks the phone or e-mail).',
  scopes: ['read'],
  input: z.object({ range: z.enum(['overdue', 'today', 'next7']), limit, cursor }),
  async run(a, { db }) {
    const now = new Date();
    const rows =
      a.range === 'next7'
        ? [
            ...(await listReminders(db, 'today', now)).rows,
            ...(await listReminders(db, 'upcoming', now)).rows.filter(
              (r) => +r.dueAt < +now + 7 * 86_400_000,
            ),
          ]
        : (await listReminders(db, a.range, now)).rows;

    return page(
      rows.map((r) => ({
        id: r.id,
        leadId: r.leadId,
        dealId: r.dealId,
        leadName: r.leadName,
        title: r.title,
        notes: r.notes,
        dueAt: r.dueAt,
        status: r.status,
        messageChannel: r.messageChannel,
        messageBody: r.messageBody,
        messageSubject: r.messageSubject,
        messageBcc: r.messageBcc,
        ...messageLinks(r, { phoneE164: r.phone, email: r.email }),
      })),
      a.cursor,
      a.limit,
    );
  },
});

export const renderMessage = op({
  name: 'crm_render_message',
  description:
    'Renders a message template for the lead and returns the text and the WhatsApp link. Never sends anything.',
  scopes: ['read'],
  input: z.object({ leadId: id, templateKey: z.string() }),
  async run(a, { db }) {
    const base = found(await getLead(db, a.leadId));
    const [tpl] = await db
      .select()
      .from(messageTemplates)
      .where(eq(messageTemplates.key, a.templateKey));

    found(tpl, 'Template');

    const profile = await getSetting(db, 'owner_profile');
    const m = renderTemplate(
      tpl!.body,
      templateValues(base.lead, base.niche, base.region, profile),
    );

    return {
      text: m.text,
      missing: m.missing,
      blocked: m.blocked,
      waLink: m.blocked ? null : whatsappUrl(base.lead.phoneE164, m.text),
    };
  },
});

export const dashboardSummary = op({
  name: 'crm_dashboard_summary',
  description:
    'Dashboard KPIs, follow-ups, funnel, distributions, prospecting and alerts. Period: 7, 30 or 90 days, or "all" (default 30). Snoozed deals are left out of the open-deal numbers (KPIs, funnel and the follow-ups tied to them) unless include_snoozed is true.',
  scopes: ['read'],
  input: z.object({
    period: z
      .union([z.literal(7), z.literal(30), z.literal(90), z.enum(['7', '30', '90', 'all'])])
      .default(30)
      .describe('Days (7, 30 or 90) or "all"; default 30'),
    include_snoozed: z
      .boolean()
      .default(false)
      .describe('true: also counts the snoozed deals (default false)'),
  }),
  run: async (a, { db }) => {
    const d = await getDashboard(db, {
      period: toPeriod(a.period),
      includeSnoozed: a.include_snoozed,
    });

    return {
      ...d,
      // the numbers of an alert are for the interface, which writes its own text
      alerts: d.alerts.map(({ kind, message, href }) => ({ kind, message, href })),
    };
  },
});

export const nichesList = op({
  name: 'niches_list',
  description: 'Registered niches (with the data used in the score).',
  scopes: ['read', 'prospecting'],
  prospecting: true,
  input: z.object({ cursor, limit }),
  async run(a, { db }) {
    const rows = await db.select().from(niches).orderBy(asc(niches.name));

    return page(rows, a.cursor, a.limit);
  },
});

export const regionsList = op({
  name: 'regions_list',
  description: 'Registered regions (label "UF - City - Neighborhood").',
  scopes: ['read', 'prospecting'],
  prospecting: true,
  input: z.object({ cursor, limit }),
  async run(a, { db }) {
    const { regions: all } = await getCatalog(db);

    return page(all, a.cursor, a.limit);
  },
});

// ---------- escrita ----------
const diagnosisFields = {
  complaints: z.string().nullable(),
  decision_maker_contact: z.string().nullable(),
  email: z.string().nullable(),
  has_active_ads: z.boolean(),
  has_whatsapp: z.boolean(),
  instagram: z.string().nullable(),
  instagram_active: z.boolean(),
  other_socials: z.string().nullable(),
  owner_replies_reviews: z.boolean().nullable(),
  strong_local_competition: z.boolean(),
  website_status: z.enum(websiteStatuses as [string, ...string[]]),
  website_url: z.string().nullable(),
};
const patch = z
  .object({
    session_url: z.string().nullable(),
    next_action: z.string().nullable(),
    pitch: z.string().nullable(),
    priority: z.number().int().nullable(),
    contact_status: z.enum(contactStatuses as [string, ...string[]]),
    notes: z.string().nullable(),
    channel: z.string().nullable(),
    response_or_objection: z.string().nullable(),
    origin: z.enum(leadOrigins),
    ...diagnosisFields,
  })
  .partial()
  .strict();

const leadValues = (p: z.infer<typeof patch>): LeadValues => ({
  ...('session_url' in p ? { sessionUrl: p.session_url } : {}),
  ...('next_action' in p ? { nextAction: p.next_action } : {}),
  ...('pitch' in p ? { pitch: p.pitch } : {}),
  ...('priority' in p ? { priority: p.priority } : {}),
  ...(p.contact_status
    ? { contactStatus: p.contact_status as (typeof contactStatuses)[number] }
    : {}),
  ...('notes' in p ? { notes: p.notes } : {}),
  ...(p.origin ? { origin: p.origin } : {}),
  ...('channel' in p ? { channel: p.channel } : {}),
  ...('response_or_objection' in p ? { responseOrObjection: p.response_or_objection } : {}),
  ...('complaints' in p ? { complaints: p.complaints } : {}),
  ...('decision_maker_contact' in p ? { decisionMakerContact: p.decision_maker_contact } : {}),
  ...('email' in p ? { email: p.email } : {}),
  ...('has_active_ads' in p ? { hasActiveAds: p.has_active_ads } : {}),
  ...('has_whatsapp' in p ? { hasWhatsapp: p.has_whatsapp } : {}),
  ...('instagram' in p ? { instagram: p.instagram } : {}),
  ...('instagram_active' in p ? { instagramActive: p.instagram_active } : {}),
  ...('other_socials' in p ? { otherSocials: p.other_socials } : {}),
  ...('owner_replies_reviews' in p ? { ownerRepliesReviews: p.owner_replies_reviews } : {}),
  ...('strong_local_competition' in p
    ? { strongLocalCompetition: p.strong_local_competition }
    : {}),
  ...('website_status' in p
    ? { websiteStatus: p.website_status as (typeof websiteStatuses)[number] }
    : {}),
  ...('website_url' in p ? { websiteUrl: p.website_url } : {}),
});

export const updateLeadOp = op({
  name: 'crm_update_lead',
  description:
    'Updates the allowed lead fields: session_url, next_action, pitch, priority, contact_status, notes, channel, response_or_objection, origin (lead origin enum) and the diagnosis fields (website_url, website_status, instagram, other_socials, email, decision_maker_contact, has_whatsapp, has_active_ads, instagram_active, owner_replies_reviews, complaints, strong_local_competition). Recalculates the score. An empty patch writes nothing and returns the current lead.',
  scopes: ['write'],
  input: z.object({ id, patch }),
  async run(a, { db, actor }) {
    const p = a.patch;

    if (Object.keys(p).length === 0) return found(await getLead(db, a.id)).lead;

    return db.transaction(async (tx) => {
      const lead = await updateLead(tx, a.id, leadValues(p));

      await audit(tx, {
        entity: 'lead',
        entityId: a.id,
        action: 'update',
        actor,
        diff: { fields: Object.keys(p) },
      });

      return lead;
    });
  },
});

interface EffectsWithKeys {
  deal:
    | ({
        fromStageKey: null | string;
        toStageKey: null | string;
      } & NonNullable<InteractionEffects['deal']>)
    | null;
  leadStatus: InteractionEffects['leadStatus'];
}

/**
 * Adds the stage keys (`fromStageKey`/`toStageKey`) to the proposed and applied
 * effects, so the assistant can call `crm_move_deal` with `stageKey`. A single
 * query for both.
 */
async function withStageKeys(
  db: Db,
  proposed: InteractionEffects,
  applied: InteractionEffects,
): Promise<{ applied: EffectsWithKeys; proposed: EffectsWithKeys }> {
  const ids = [
    ...new Set(
      [proposed.deal, applied.deal].flatMap((d) => (d ? [d.fromStageId, d.toStageId] : [])),
    ),
  ];
  const rows = ids.length
    ? await db
        .select({ id: dealStages.id, key: dealStages.key })
        .from(dealStages)
        .where(inArray(dealStages.id, ids))
    : [];
  const key = (stageId: number): null | string => rows.find((r) => r.id === stageId)?.key ?? null;
  const add = ({ deal, leadStatus }: InteractionEffects): EffectsWithKeys => ({
    deal: deal
      ? { ...deal, fromStageKey: key(deal.fromStageId), toStageKey: key(deal.toStageId) }
      : null,
    leadStatus,
  });

  return { proposed: add(proposed), applied: add(applied) };
}

export const saveDiagnosisOp = op({
  name: 'crm_save_diagnosis',
  description:
    'Saves a lead diagnosis in one go: writes the confirmed fields in `patch` (the same as crm_update_lead, including session_url, pitch and next_action), records `diagnosis` as an internal note on the timeline and, by default, does NOT move the deal or change the lead status. With advance: true, it moves the open deal from "A diagnosticar" to "A abordar"; with sync_lead_status: true, the lead status follows the stage. The deal staying in or entering "A diagnosticar" never changes the status; only the move to "A abordar" does. dealMoved.suggested says the deal was eligible and leadStatus.proposed carries the status change that would happen; offer it to the owner. If the lead has no open deal or it is already past that stage, it only writes and gives the reason in dealMoved. Optional `approaches` creates the approach plan reminders (each with an optional ready-to-send message) in the same transaction; the response lists them in `reminders`.',
  scopes: ['write'],
  input: z.object({
    id,
    patch,
    diagnosis: z.string().min(1).optional(),
    advance: z
      .boolean()
      .default(false)
      .describe('true: moves the deal from "A diagnosticar" to "A abordar"'),
    sync_lead_status: z
      .boolean()
      .default(false)
      .describe('true: the lead status follows the target stage (only applies with advance)'),
    approaches: z
      .array(
        z.object({
          dueAt: when,
          title: z.string().min(1),
          dealId: id.nullable().optional(),
          notes: z.string().nullable().optional(),
          durationMin: z.number().int().min(1).optional(),
          message: messageInput,
        }),
      )
      .max(10)
      .optional()
      .describe(
        'Approach plan (usually three messages on three dates): each item becomes an open reminder, created in the same transaction as the diagnosis. Any failure rolls everything back.',
      ),
  }),
  run: (a, { db, actor }) =>
    saveDiagnosis(db, {
      actor,
      advance: a.advance,
      approaches: a.approaches?.map((x) => ({ ...x, dueAt: new Date(x.dueAt) })),
      diagnosis: a.diagnosis,
      leadId: a.id,
      syncLeadStatus: a.sync_lead_status,
      values: leadValues(a.patch),
    }),
});

export const setDnc = op({
  name: 'crm_set_do_not_contact',
  description:
    'Marks the lead as "Não contatar" (cancels reminders, loses deals and, with optOut, suppresses it).',
  scopes: ['write'],
  input: z.object({ id, reason: z.string().min(1), optOut: z.boolean().default(false) }),
  async run(a, { db, actor }) {
    await db.transaction(async (tx) => {
      await setDoNotContact(tx, a.id, { reason: a.reason, optOut: a.optOut });
      await audit(tx, {
        entity: 'lead',
        entityId: a.id,
        action: 'do_not_contact',
        actor,
        diff: { optOut: a.optOut },
      });
    });

    return { id: a.id, doNotContact: true, optOut: a.optOut };
  },
});

export const logInteractionOp = op({
  name: 'crm_log_interaction',
  description:
    'Logs an interaction and applies the follow-up rules. By default it does NOT move the deal or change the lead status: the response carries in effects.proposed what would change (stage and status) and in effects.applied what was done. Offer the changes to the owner and apply them with crm_move_deal / crm_update_lead (contact_status), or ask for them right away with advance_deal and sync_lead_status. `summary` is the short title shown on the timeline (up to ~120 characters); the detail (full text, links, diagnosis) goes in `body`, up to 5000 characters. Pass `occurredAt` (ISO 8601 with offset) when recording something that already happened; future dates are rejected, and automatic follow-ups from a backdated interaction are never created already overdue.',
  scopes: ['write'],
  input: z.object({
    leadId: id,
    dealId: id.nullable().optional(),
    type: z.enum(interactionTypes as unknown as [string, ...string[]]),
    direction: z.enum(['outbound', 'inbound', 'internal']),
    outcome: z
      .enum([
        'no_answer',
        'replied',
        'interested',
        'not_interested',
        'asked_later',
        'meeting_set',
        'proposal_requested',
        'opt_out',
      ])
      .optional(),
    summary: z
      .string()
      .min(1)
      .describe('Short interaction title (recommended up to ~120 characters)'),
    body: z
      .string()
      .trim()
      .max(5000)
      .nullable()
      .optional()
      .describe('Interaction detail (up to 5000 characters); empty becomes null'),
    occurredAt: historyDate
      .optional()
      .describe(
        'When it really happened (ISO 8601 with offset, e.g. 2026-12-01T14:30:00-03:00). Defaults to now. Use it only to record something that happened earlier; it cannot be in the future. Backdated entries are flagged in the CRM.',
      ),
    advance_deal: z
      .boolean()
      .default(false)
      .describe('true: takes the open deal to the interaction stage (Abordado/Em conversa)'),
    sync_lead_status: z
      .boolean()
      .default(false)
      .describe('true: changes the lead status (Abordado/Respondeu and that of the target stage)'),
  }),
  async run(a, { db, actor }) {
    return db.transaction(async (tx) => {
      const { advance_deal, sync_lead_status, ...rest } = a;
      const r = await logInteraction(
        tx,
        {
          ...rest,
          body: a.body || null,
          occurredAt: a.occurredAt ? new Date(a.occurredAt) : undefined,
          type: a.type as Parameters<typeof logInteraction>[1]['type'],
          createdBy: 'mcp',
        },
        { effects: { advanceDeal: advance_deal, syncStatus: sync_lead_status } },
      );

      await audit(tx, {
        entity: 'interaction',
        entityId: String(r.interaction.id),
        action: 'create',
        actor,
        diff: { leadId: a.leadId, advanceDeal: advance_deal, syncLeadStatus: sync_lead_status },
      });

      return {
        interaction: r.interaction,
        reminderIds: r.reminderIds,
        effects: await withStageKeys(tx, r.effects.proposed, r.effects.applied),
      };
    });
  },
});

export const createDealOp = op({
  name: 'crm_create_deal',
  description:
    'Creates a deal for the lead (default stage: "A diagnosticar"). Creating it in "A diagnosticar" does not change the lead status; in any other open stage the lead status follows the stage (forward only).',
  scopes: ['write'],
  input: z.object({
    leadId: id,
    title: z.string().optional(),
    value: dealValueInput.optional(),
    stageKey: z.string().optional(),
  }),
  async run(a, { db, actor }) {
    return db.transaction(async (tx) => {
      const d = await createDeal(tx, {
        ...a,
        value: a.value === undefined ? undefined : toDealValue(a.value),
        source: 'mcp',
      });

      await audit(tx, {
        entity: 'deal',
        entityId: d.id,
        action: 'create',
        actor,
        diff: { leadId: a.leadId },
      });

      return d;
    });
  },
});

export const updateDealOp = op({
  name: 'crm_update_deal',
  description:
    'Changes the value (BRL) of a deal in any state (open, won or lost). value in reais, with a dot as the decimal separator and no thousands separator (e.g. 1500 or "1500.50"); null clears the value. Does not move the deal or change the lead status.',
  scopes: ['write'],
  input: z.object({ dealId: id, value: dealValueInput }),
  async run(a, { db, actor }) {
    return db.transaction(async (tx) => {
      const prev = await lockDeal(tx, a.dealId);

      const value = toDealValue(a.value);
      const d = await updateDeal(tx, a.dealId, { value });

      await audit(tx, {
        entity: 'deal',
        entityId: a.dealId,
        action: 'update',
        actor,
        diff: { value: { from: prev.value, to: value } },
      });

      return d;
    });
  },
});

export const moveDealOp = op({
  name: 'crm_move_deal',
  description:
    'Moves the deal to another stage (top or bottom of the column). Between open stages, it only changes the lead status with sync_lead_status: true (the response of those moves carries leadStatus.proposed and leadStatus.applied). Entering "A diagnosticar" between open stages never changes the lead status, even with sync_lead_status: true; reopening a closed deal there still sets it. Ganho/Perdido and reopening a closed deal always update the status. Perdido requires lostReason.',
  scopes: ['write'],
  input: z.object({
    dealId: id,
    stageKey: z.string(),
    placement: z.enum(['top', 'bottom']).default('bottom'),
    lostReason: z.string().optional(),
    sync_lead_status: z
      .boolean()
      .default(false)
      .describe('true: the lead status follows the target stage (open stages)'),
  }),
  async run(a, { db, actor }) {
    return db.transaction(async (tx) => {
      const [stage] = await tx.select().from(dealStages).where(eq(dealStages.key, a.stageKey));

      found(stage, 'Stage');

      let out;

      if (stage!.isWon) out = await winDeal(tx, { dealId: a.dealId });
      else if (stage!.isLost) {
        if (!a.lostReason)
          throw new ApiError('validation_error', 'lostReason is required for "Perdido"');

        out = await loseDeal(tx, { dealId: a.dealId, reason: a.lostReason });
      } else {
        const [first] =
          a.placement === 'top'
            ? await tx
                .select({ id: deals.id })
                .from(deals)
                .where(
                  and(
                    eq(deals.stageId, stage!.id),
                    eq(deals.status, 'open'),
                    ne(deals.id, a.dealId),
                  ),
                )
                .orderBy(asc(deals.position))
                .limit(1)
            : [];

        out = await moveDeal(tx, {
          dealId: a.dealId,
          stageId: stage!.id,
          source: 'mcp',
          nextId: first?.id ?? null,
          syncLeadStatus: a.sync_lead_status,
        });
      }

      await audit(tx, {
        entity: 'deal',
        entityId: a.dealId,
        action: 'move',
        actor,
        diff: { stageKey: a.stageKey, syncLeadStatus: a.sync_lead_status },
      });

      return out;
    });
  },
});

const leadContact = async (
  db: Db,
  leadId: string,
): Promise<{ email: null | string; phoneE164: null | string }> => {
  const [l] = await db
    .select({ phoneE164: leads.phoneE164, email: leads.email })
    .from(leads)
    .where(eq(leads.id, leadId));

  return l ?? { phoneE164: null, email: null };
};

export const createReminderOp = op({
  name: 'crm_create_reminder',
  description:
    'Creates a reminder for the lead, optionally with a ready-to-send `message` (channel whatsapp | email | other, body, and for e-mail a subject and bcc). Returns the reminder with waLink / mailtoLink built from the lead contact (null when not applicable or the lead lacks the phone or e-mail). Nothing is sent automatically.',
  scopes: ['write'],
  input: z.object({
    leadId: id,
    dealId: id.nullable().optional(),
    title: z.string().min(1),
    notes: z.string().nullable().optional(),
    dueAt: when,
    durationMin: z.number().int().min(1).optional(),
    message: messageInput,
  }),
  async run(a, { db, actor }) {
    return db.transaction(async (tx) => {
      const r = await createReminder(tx, { ...a, dueAt: new Date(a.dueAt), source: 'mcp' });

      await audit(tx, { entity: 'reminder', entityId: r.id, action: 'create', actor });

      return { ...r, ...messageLinks(r, await leadContact(tx, r.leadId)) };
    });
  },
});

export const updateReminderOp = op({
  name: 'crm_update_reminder',
  description:
    'Edits an open reminder: title, notes, dueAt, durationMin and the ready-to-send `message` (null clears it, omitting it leaves it unchanged). Returns the reminder with waLink/mailtoLink. A closed reminder returns conflict.',
  scopes: ['write'],
  input: z
    .object({
      id,
      title: z.string().min(1).optional(),
      notes: z.string().nullable().optional(),
      dueAt: when.optional(),
      durationMin: z.number().int().min(1).optional(),
      message: messageInput,
    })
    .refine((v) => Object.keys(v).some((k) => k !== 'id' && v[k as keyof typeof v] !== undefined), {
      message: 'Provide at least one field to change',
    }),
  async run({ id: reminderId, dueAt, ...a }, { db, actor }) {
    return db.transaction(async (tx) => {
      const patch = { ...a, ...(dueAt ? { dueAt: new Date(dueAt) } : {}) };
      const r = await updateReminder(tx, reminderId, patch);

      await audit(tx, {
        entity: 'reminder',
        entityId: reminderId,
        action: 'update',
        actor,
        diff: { fields: Object.keys(patch) },
      });

      return { ...r, ...messageLinks(r, await leadContact(tx, r.leadId)) };
    });
  },
});

export const completeReminderOp = op({
  name: 'crm_complete_reminder',
  description:
    'Completes an open reminder. Optional `completedAt` (ISO 8601 with offset) records when it was really done; it cannot be in the future and a backdated completion is flagged in the CRM. A closed reminder returns conflict.',
  scopes: ['write'],
  input: z.object({
    id,
    completedAt: historyDate
      .optional()
      .describe(
        'When it was really done (ISO 8601 with offset). Defaults to now; cannot be in the future.',
      ),
  }),
  async run(a, { db, actor }) {
    return db.transaction(async (tx) => {
      const r = await completeReminder(tx, a.id, {
        completedAt: a.completedAt ? new Date(a.completedAt) : undefined,
      });

      await audit(tx, {
        entity: 'reminder',
        entityId: a.id,
        action: 'complete',
        actor,
        diff: { completedAt: a.completedAt ?? null },
      });

      return r;
    });
  },
});

export const snoozeReminderOp = op({
  name: 'crm_snooze_reminder',
  description: 'Postpones a reminder: `preset` (1h, tomorrow, plus2bd) or `until` (date/time).',
  scopes: ['write'],
  input: z
    .object({ id, preset: z.enum(snoozePresets).optional(), until: when.optional() })
    .refine((v) => v.preset || v.until, { message: 'Provide preset or until' }),
  async run(a, { db, actor }) {
    return db.transaction(async (tx) => {
      const r = await snoozeReminder(tx, a.id, a.until ? { at: new Date(a.until) } : a.preset!);

      await audit(tx, { entity: 'reminder', entityId: a.id, action: 'snooze', actor });

      return r;
    });
  },
});

// ---------- prospecting ----------
export const upsertLeadsOp = op({
  name: 'crm_upsert_leads',
  description:
    'Creates or updates leads coming from prospecting (idempotent by runId; only machine fields on existing leads). Optional `origin` (default prospecting_automatic) only applies on creation: an existing lead keeps its origin. Every created lead, and every existing lead that never had a deal and is still Novo/A abordar, gets an open deal at "A diagnosticar" (title = lead name) in the same transaction; listed in `dealsCreated`. If the "A diagnosticar" stage is missing or archived the whole batch fails with `conflict` and nothing is saved.',
  scopes: ['write', 'prospecting'],
  prospecting: true,
  input: upsertInput,
  run: (a, { db, actor }) => upsertLeads(db, a, actor),
});

export const queueClaimNext = op({
  name: 'queue_claim_next',
  description:
    'Claims the next queue item (30 min lease). Repeating with the same runId returns the same item. `null` if the queue is empty.',
  scopes: ['prospecting'],
  prospecting: true,
  input: z.object({ runId: z.string().min(1).max(200) }),
  async run(a, { db }) {
    return { item: await claimNext(db, a.runId) };
  },
});

export const queueComplete = op({
  name: 'queue_complete',
  description: 'Completes the queue item (idempotent).',
  scopes: ['prospecting'],
  prospecting: true,
  input: z.object({
    position: z.number().int(),
    runId: z.string().min(1).max(200),
    status: z.enum(['done', 'error']),
    leadsAdded: z.number().int().min(0).default(0),
    notes: z.string().nullable().optional(),
  }),
  async run(a, { db }) {
    return { item: found(await completeItem(db, a), 'Queue item') };
  },
});

export const apiUsageToday = op({
  name: 'api_usage_today',
  description: 'Places API usage today: `{requestsToday, budget, remaining}`.',
  scopes: ['prospecting'],
  prospecting: true,
  input: z.object({}),
  run: (_a, { db }) => usageToday(db),
});

export const apiUsageLog = op({
  name: 'api_usage_log',
  description: 'Logs API usage (one record per runId; repeating does not add it up again).',
  scopes: ['prospecting'],
  prospecting: true,
  input: z.object({
    runId: z.string().min(1).max(200),
    queuePosition: z.number().int().optional(),
    requests: z.number().int().min(0),
    leadsSaved: z.number().int().min(0).default(0),
    note: z.string().nullable().optional(),
  }),
  run: (a, { db }) => logUsage(db, a),
});

export const snoozeDealOp = op({
  name: 'crm_snooze_deal',
  description:
    'Snoozes an open deal until `resume_on` (YYYY-MM-DD, after today and at most one year ahead). Until that date the deal leaves the metrics and the default funnel view, but stays open on the same stage. Its open reminders are rescheduled keeping the distance in business days; the response carries the deal (snoozedUntil) and remindersMoved. If it is already snoozed, it changes the date. A won or lost deal returns conflict. Does not move the deal or change the lead status.',
  scopes: ['write'],
  input: z.object({
    dealId: id,
    resume_on: z.iso
      .date()
      .describe('Resume date, YYYY-MM-DD (São Paulo), after today and up to one year ahead'),
  }),
  run: (a, { db, actor }) => snoozeDeal(db, { actor, dealId: a.dealId, until: a.resume_on }),
});

export const unsnoozeDealOp = op({
  name: 'crm_unsnooze_deal',
  description:
    'Reactivates a snoozed deal now: it goes back to the metrics and the default funnel view. Reminders are not rescheduled. If the deal is not snoozed, it is returned unchanged.',
  scopes: ['write'],
  input: z.object({ dealId: id }),
  run: (a, { db, actor }) => unsnoozeDeal(db, { actor, dealId: a.dealId }),
});

export const ALL_OPS = [
  searchLeads,
  getLeadFull,
  upsertLeadsOp,
  updateLeadOp,
  saveDiagnosisOp,
  setDnc,
  logInteractionOp,
  createDealOp,
  updateDealOp,
  moveDealOp,
  snoozeDealOp,
  unsnoozeDealOp,
  listRemindersOp,
  createReminderOp,
  updateReminderOp,
  completeReminderOp,
  snoozeReminderOp,
  renderMessage,
  dashboardSummary,
  queueClaimNext,
  queueComplete,
  apiUsageToday,
  apiUsageLog,
  nichesList,
  regionsList,
] as const;
export const opByName = new Map<string, Op>(ALL_OPS.map((o) => [o.name, o as unknown as Op]));

export { inArray };
