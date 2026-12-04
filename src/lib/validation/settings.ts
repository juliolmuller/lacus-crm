import { z } from 'zod';

const points = z.number().min(0);

export const scoreWeights = z.object({
  website: points,
  reputation: points,
  marketing: points,
  ticket: points,
  directContact: points,
  competition: points,
});

export const scoreThresholds = z.object({
  green: z.number().int().min(0).max(100),
  yellow: z.number().int().min(0).max(100),
  minRating: z.number().min(0).max(5),
  minReviews: z.number().int().min(0),
  ticketPoints: z.object({ high: points, medium: points, low: points }),
});

export const automationMode = z.enum(['ask', 'auto', 'off']);
export type AutomationMode = z.infer<typeof automationMode>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use AAAA-MM-DD');

export const settingSchemas = {
  score_weights: scoreWeights,
  score_thresholds: scoreThresholds,
  places_daily_budget: z.number().int().positive(),
  calendar_defaults: z.object({ popupReminderMinutes: z.array(z.number().int().min(0)) }),
  business_calendar: z.object({
    extraHolidays: z.array(z.object({ date: isoDate, name: z.string() })),
  }),
  status_automation: z.object({
    interactionOutbound: automationMode,
    interactionInbound: automationMode,
    stageLeadStatus: automationMode,
  }),
  owner_profile: z.object({
    name: z.string().optional(),
    signature: z.string().optional(),
    portfolioUrl: z.union([z.url(), z.literal('')]).optional(),
  }),
} as const;

/**
 * The owner's choice in the confirmation dialog of an interaction's effects.
 */
export const interactionDecision = z.object({ apply: z.boolean(), remember: z.boolean() });
export type InteractionDecision = z.infer<typeof interactionDecision>;

export type StatusAutomation = z.infer<(typeof settingSchemas)['status_automation']>;

export type SettingKey = keyof typeof settingSchemas;

export const settingDefaults: { [K in SettingKey]: z.infer<(typeof settingSchemas)[K]> } = {
  score_weights: {
    website: 30,
    reputation: 20,
    marketing: 15,
    ticket: 15,
    directContact: 10,
    competition: 10,
  },
  score_thresholds: {
    green: 70,
    yellow: 40,
    minRating: 4.0,
    minReviews: 20,
    ticketPoints: { high: 15, medium: 7.5, low: 0 },
  },
  places_daily_budget: 30,
  calendar_defaults: { popupReminderMinutes: [10, 0] },
  business_calendar: { extraHolidays: [] },
  owner_profile: {},
  status_automation: {
    interactionOutbound: 'ask',
    interactionInbound: 'ask',
    stageLeadStatus: 'auto',
  },
};

/**
 * Value stored in the database that does not pass the key's schema (pending
 * migration or corrupted data); it is a server error, not an input error.
 */
export class SettingError extends Error {
  public constructor(
    public key: SettingKey,
    public issues: z.ZodError['issues'],
  ) {
    super(`Invalid setting in the database: ${key}`);
  }
}

/**
 * Validates the value of a `settings` key; throws SettingError if invalid.
 */
export const parseSetting = <K extends SettingKey>(
  key: K,
  value: unknown,
): z.infer<(typeof settingSchemas)[K]> => {
  const r = settingSchemas[key].safeParse(value);

  if (!r.success) throw new SettingError(key, r.error.issues);

  return r.data as z.infer<(typeof settingSchemas)[K]>;
};
