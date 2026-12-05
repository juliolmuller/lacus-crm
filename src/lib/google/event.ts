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
  const next = lead.nextAction ? `Próxima ação: ${lead.nextAction}` : null;
  const notes = r.notes ? `Notas: ${r.notes}` : null;
  const message = messageBlock(r, lead);
  const assemble = (
    nextLine: null | string,
    notesLine: null | string,
    messageLines: string[],
  ): string =>
    [
      nextLine,
      lead.phoneE164 && `Telefone: ${lead.phoneE164}`,
      wa && `WhatsApp: ${wa}`,
      `Lead: ${opts.appUrl}/leads/${r.leadId}`,
      notesLine,
      ...messageLines,
    ]
      .filter(Boolean)
      .join('\n');
  let description = assemble(next, notes, message?.withLink ?? []);

  if (description.length > DESCRIPTION_MAX) {
    // Drop the message link, then give the free room to the next action and the notes, in
    // that order (each clipped with an ellipsis). The rest, message text included, always stays.
    const messageLines = message?.plain ?? [];
    let room = DESCRIPTION_MAX - assemble(null, null, messageLines).length;
    const fit = (line: null | string): null | string => {
      // the line costs its length plus a line break
      if (!line || room < 3) return null;

      const out = clip(line, room - 1);

      room -= out.length + 1;

      return out;
    };

    description = assemble(fit(next), fit(notes), messageLines);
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
