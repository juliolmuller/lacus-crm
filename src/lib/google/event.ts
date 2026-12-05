import {
  messageOf,
  type ReminderMessageChannel,
  reminderMessageLink,
  whatsappUrl,
} from '@/lib/leads/links';

import { type CalendarEvent } from './calendar-api';

const TZ = 'America/Sao_Paulo';

/**
 * Conservative guard (Google documents no maximum for the description): past it
 * the message link is dropped and only the readable text stays
 * (docs/GOOGLE.md).
 */
export const DESCRIPTION_MAX = 8000;

/**
 * `next_action` has no length limit upstream: clipped so it can never use up
 * the description on its own.
 */
export const NEXT_ACTION_MAX = 1000;

const CHANNEL_LABEL: Record<ReminderMessageChannel, string> = {
  whatsapp: 'WhatsApp',
  email: 'e-mail',
  other: '',
};

/**
 * Reminder → event mapping (SPEC 10).
 */
export function buildEvent(
  r: {
    dueAt: Date;
    durationMin: number;
    id: string;
    leadId: string;
    messageBcc?: null | string;
    messageBody?: null | string;
    messageChannel?: null | ReminderMessageChannel;
    messageSubject?: null | string;
    notes: null | string;
    title: string;
  },
  lead: {
    email?: null | string;
    name: string;
    nextAction: null | string;
    phoneE164: null | string;
  },
  opts: { appUrl: string; popupMinutes: number[] },
): CalendarEvent {
  const wa = whatsappUrl(lead.phoneE164);
  const head = [
    lead.nextAction && `Próxima ação: ${clip(lead.nextAction, NEXT_ACTION_MAX)}`,
    lead.phoneE164 && `Telefone: ${lead.phoneE164}`,
    wa && `WhatsApp: ${wa}`,
    `Lead: ${opts.appUrl}/leads/${r.leadId}`,
  ];
  const notes = r.notes ? `Notas: ${r.notes}` : null;
  const message = messageBlock(r, lead);
  const join = (lines: Array<false | null | string | undefined>): string =>
    lines.filter(Boolean).join('\n');
  let description = join([...head, notes, ...(message?.withLink ?? [])]);

  if (description.length > DESCRIPTION_MAX) {
    // first drop the message link, then shorten the notes: the message text always stays
    const rest = join([...head, ...(message?.plain ?? [])]);
    const budget = DESCRIPTION_MAX - rest.length - 1;

    description = join([
      ...head,
      notes
        && (notes.length <= budget ? notes : budget > 1 ? `${notes.slice(0, budget - 1)}…` : null),
      ...(message?.plain ?? []),
    ]);
  }

  return {
    summary: `Follow-up: ${lead.name} – ${r.title}`,
    description,
    start: { dateTime: r.dueAt.toISOString(), timeZone: TZ },
    end: {
      dateTime: new Date(r.dueAt.getTime() + r.durationMin * 60_000).toISOString(),
      timeZone: TZ,
    },
    reminders: {
      useDefault: false,
      overrides: opts.popupMinutes.map((minutes) => ({ method: 'popup', minutes })),
    },
    extendedProperties: { private: { crmReminderId: r.id, crmLeadId: r.leadId } },
  };
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/**
 * "Mensagem pronta" lines of the event description: with the one-click link,
 * and the same without it (the fallback for very long texts). The text always
 * follows, so it stays readable when the link is not clickable.
 */
function messageBlock(
  r: Parameters<typeof buildEvent>[0],
  lead: { email?: null | string; phoneE164: null | string },
): { plain: string[]; withLink: string[] } | null {
  const msg = messageOf({
    messageChannel: r.messageChannel ?? null,
    messageBody: r.messageBody ?? null,
    messageSubject: r.messageSubject ?? null,
    messageBcc: r.messageBcc ?? null,
  });

  if (!msg) return null;

  const link = reminderMessageLink(msg, { phoneE164: lead.phoneE164, email: lead.email });
  const label = CHANNEL_LABEL[msg.channel];
  const head = label ? `Mensagem pronta (${label})` : 'Mensagem pronta';
  const missing =
    link?.missing === 'phone'
      ? 'sem telefone no lead'
      : link?.missing === 'email'
        ? 'sem e-mail no lead'
        : null;
  const details = [
    msg.channel === 'email' && msg.subject && `Assunto: ${msg.subject}`,
    msg.channel === 'email' && msg.bcc && `Cco: ${msg.bcc}`,
    'Texto da mensagem:',
    msg.body,
  ];

  return {
    withLink: [`${head}: ${link?.url ?? missing ?? ''}`.trimEnd(), ...details].filter(
      (l): l is string => typeof l === 'string' && l !== '',
    ),
    plain: [`${head}: ${missing ?? ''}`.trimEnd(), ...details].filter(
      (l): l is string => typeof l === 'string' && l !== '',
    ),
  };
}
