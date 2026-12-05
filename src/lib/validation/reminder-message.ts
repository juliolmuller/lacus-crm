import { z } from 'zod';

export const reminderMessageChannels = ['whatsapp', 'email', 'other'] as const;

export const MESSAGE_BODY_MAX = 1500;
export const MESSAGE_SUBJECT_MAX = 200;
export const BCC_MAX = 10;

const BCC_ERROR = 'Cco: informe e-mails válidos separados por vírgula';

/**
 * BCC as typed ("a@x.com; B@y.com, a@x.com") → `a@x.com,b@y.com` (trimmed,
 * lowercased, de-duplicated, at most 10 valid addresses); empty becomes
 * `null`.
 */
export const bccList = z
  .string()
  .transform((raw, ctx): null | string => {
    const list = [
      ...new Set(
        raw
          .split(/[,;]/)
          .map((a) => a.trim().toLowerCase())
          .filter(Boolean),
      ),
    ];

    if (list.length > BCC_MAX || !list.every((a) => z.email().safeParse(a).success)) {
      ctx.addIssue({ code: 'custom', message: BCC_ERROR });

      return z.NEVER;
    }

    return list.length ? list.join(',') : null;
  })
  .describe(
    `E-mail only: up to ${BCC_MAX} addresses separated by commas or semicolons (stored as a@x.com,b@y.com).`,
  );

/**
 * Ready-to-send message of a reminder: an all-or-nothing group. `subject` and
 * `bcc` only apply to `email`; for the other channels they are dropped.
 */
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
      .trim()
      .max(MESSAGE_SUBJECT_MAX, 'O assunto passa de 200 caracteres')
      .nullish()
      .describe(`E-mail only: subject (up to ${MESSAGE_SUBJECT_MAX} characters).`),
    bcc: bccList.nullish(),
  })
  .transform((m) => ({
    channel: m.channel,
    body: m.body,
    subject: m.channel === 'email' ? m.subject || null : null,
    bcc: m.channel === 'email' ? (m.bcc ?? null) : null,
  }));

export type ReminderMessage = z.output<typeof reminderMessage>;
