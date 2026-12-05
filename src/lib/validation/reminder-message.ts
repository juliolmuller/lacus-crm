import { z } from 'zod';

export const reminderMessageChannels = ['whatsapp', 'email', 'other'] as const;

export const MESSAGE_BODY_MAX = 1500;
export const MESSAGE_SUBJECT_MAX = 200;
export const BCC_MAX = 10;

/**
 * Longest e-mail address (RFC 5321): keeps the BCC list, and so the Calendar
 * description, bounded.
 */
export const BCC_ADDRESS_MAX = 254;

const BCC_ERROR = 'Cco: informe e-mails válidos separados por vírgula';
const SUBJECT_ERROR = 'O assunto passa de 200 caracteres';

/**
 * Like Zod's default `email()`, but the local part is an RFC 5322 dot-atom:
 * runs of atext characters (`/`, `!`, `#`, …) separated by single dots, so a
 * leading, trailing or doubled dot is rejected. The domain still needs a dot.
 */
const bccAddress = z.email({
  pattern:
    /^[\w!#$%&'*+/=?^`{|}~-]+(?:\.[\w!#$%&'*+/=?^`{|}~-]+)*@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i,
});

/**
 * BCC as typed ("a@x.com; B@y.com, a@x.com") → `a@x.com,b@y.com` (trimmed,
 * lowercased, de-duplicated, at most 10 valid addresses); empty becomes `null`.
 * `undefined` means invalid.
 */
function normalizeBcc(raw: string): null | string | undefined {
  const list = [
    ...new Set(
      raw
        .split(/[,;]/)
        .map((a) => a.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];

  if (
    list.length > BCC_MAX
    || !list.every((a) => a.length <= BCC_ADDRESS_MAX && bccAddress.safeParse(a).success)
  )
    return undefined;

  return list.length ? list.join(',') : null;
}

/**
 * Ready-to-send message of a reminder: an all-or-nothing group. `subject` and
 * `bcc` only apply to `email`: they are validated there and discarded, without
 * being checked, for the other channels (so changing the channel never trips on
 * stale e-mail fields).
 */
export interface ReminderMessage {
  bcc: null | string;
  body: string;
  channel: (typeof reminderMessageChannels)[number];
  subject: null | string;
}

export const reminderMessage = z
  .object({
    channel: z.enum(reminderMessageChannels).describe('Where the owner will send it.'),
    body: z
      .string()
      .trim()
      .min(1, 'Escreva o texto da mensagem')
      .max(MESSAGE_BODY_MAX, 'A mensagem passa de 1.500 caracteres')
      .describe(`Final text, ready to send (1-${MESSAGE_BODY_MAX} characters).`),
    subject: z
      .string()
      .nullish()
      .describe(`E-mail only: subject (up to ${MESSAGE_SUBJECT_MAX} characters).`),
    bcc: z
      .string()
      .nullish()
      .describe(
        `E-mail only: up to ${BCC_MAX} addresses separated by commas or semicolons (stored as a@x.com,b@y.com).`,
      ),
  })
  .transform((m, ctx): ReminderMessage => {
    if (m.channel !== 'email')
      return { channel: m.channel, body: m.body, subject: null, bcc: null };

    const subject = m.subject?.trim() || null;
    const bcc = normalizeBcc(m.bcc ?? '');

    if (subject && subject.length > MESSAGE_SUBJECT_MAX) {
      ctx.addIssue({ code: 'custom', message: SUBJECT_ERROR, path: ['subject'] });

      return z.NEVER;
    }

    if (bcc === undefined) {
      ctx.addIssue({ code: 'custom', message: BCC_ERROR, path: ['bcc'] });

      return z.NEVER;
    }

    return { channel: m.channel, body: m.body, subject, bcc };
  });
