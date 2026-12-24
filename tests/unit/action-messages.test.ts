import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Locale } from '@/lib/i18n/config';
import { catalogs } from '@/lib/i18n/messages';

// Each action runs its real schema: a renamed field would silently fall back to the generic text.
let locale: Locale = 'pt-BR';

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ get: () => ({ value: locale }) }),
}));
vi.mock('@/lib/auth/dal', () => ({ requireOwner: () => Promise.resolve() }));
vi.mock('@/lib/db', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  getDb: () => ({}),
}));
vi.mock('@/lib/env', () => ({ getEnv: () => ({}) }));
vi.mock('@/lib/google/context', () => ({}));
vi.mock('@/lib/google/oauth', () => ({}));
vi.mock('@/lib/services/calendar-sync', () => ({}));

const calendar = await import('@/app/(app)/calendar/actions');
const settings = await import('@/app/(app)/settings/actions');
const funnel = await import('@/app/(app)/funnel/actions');

const ID = '00000000-0000-4000-8000-000000000000';
const reminder = { leadId: ID, title: 'Ligar', when: { at: '2026-12-01T09:30' } };
const message = { channel: 'email', subject: null, bcc: null, body: 'Texto' };
const interaction = {
  type: 'call',
  direction: 'outbound',
  outcome: null,
  summary: '',
};
const rule = {
  name: 'Regra',
  trigger: 'deal_created',
  stageId: null,
  interactionOutcome: null,
  interactionDirection: null,
  interactionType: null,
  cancelOn: [],
  cadence: [{ offsetBusinessDays: 1, time: '09:30', title: 'Passo' }],
  active: true,
};
const template = { key: 'chave', name: 'Modelo', channel: 'whatsapp', body: 'Texto' };

type Key = keyof (typeof catalogs)['en']['validation'];
type Run = () => Promise<{ ok: boolean }>;

const cases: Array<[Key, Run]> = [
  ['reminderTitle', () => calendar.createReminderAction({ ...reminder, title: '' })],
  ['invalidDateTime', () => calendar.createReminderAction({ ...reminder, when: { at: 'x' } })],
  [
    'messageBody',
    () => calendar.createReminderAction({ ...reminder, message: { ...message, body: '' } }),
  ],
  [
    'messageTooLong',
    () =>
      calendar.createReminderAction({
        ...reminder,
        message: { ...message, body: 'a'.repeat(1501) },
      }),
  ],
  [
    'messageSubject',
    () =>
      calendar.createReminderAction({
        ...reminder,
        message: { ...message, subject: 'a'.repeat(201) },
      }),
  ],
  [
    'messageBcc',
    () => calendar.createReminderAction({ ...reminder, message: { ...message, bcc: 'x' } }),
  ],
  ['summarizeInteraction', () => calendar.completeReminderAction(ID, { interaction })],
  ['describeInteraction', () => funnel.logInteractionAction({ ...interaction, leadId: ID })],
  [
    'stageName',
    () =>
      settings.saveStageAction(null, {
        name: '',
        color: 'stage-5',
        defaultProbability: null,
        leadStatus: null,
      }),
  ],
  ['ruleName', () => settings.saveRuleAction(null, { ...rule, name: '' })],
  [
    'stepTime',
    () => settings.saveRuleAction(null, { ...rule, cadence: [{ ...rule.cadence[0], time: '9h' }] }),
  ],
  [
    'stepTitle',
    () => settings.saveRuleAction(null, { ...rule, cadence: [{ ...rule.cadence[0], title: '' }] }),
  ],
  ['templateKey', () => settings.saveTemplateAction(null, { ...template, key: 'A B' })],
  ['templateName', () => settings.saveTemplateAction(null, { ...template, name: '' })],
  ['templateBody', () => settings.saveTemplateAction(null, { ...template, body: '' })],
  [
    'portfolioUrl',
    () => settings.saveProfileAction({ name: 'Fulano', portfolioUrl: 'x', signature: '' }),
  ],
  [
    'tokenName',
    () => settings.createTokenAction({ name: '', scopes: ['read'], expiresInDays: null }),
  ],
  [
    'tokenScopes',
    () => settings.createTokenAction({ name: 'Token', scopes: [], expiresInDays: null }),
  ],
];

describe.each(['pt-BR', 'en'] as const)('field messages of the actions in %s', (l) => {
  beforeEach(() => {
    locale = l;
  });

  it.each(cases)('%s', async (key, run) => {
    expect(await run()).toEqual({ ok: false, error: catalogs[l].validation[key] });
  });
});
