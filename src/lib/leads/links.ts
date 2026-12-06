import { isValidPhone, textMessage } from 'open-zap';

/**
 * Quick action links. Only http(s) becomes a link; the rest is discarded
 * (values come from a spreadsheet and from AI).
 */
export function safeUrl(raw: null | string | undefined): null | string {
  const v = (raw ?? '').trim();

  if (!v) return null;

  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`);

    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * "@profile", "profile" or URL → https://instagram.com/profile.
 */
export function instagramUrl(raw: null | string | undefined): null | string {
  const v = (raw ?? '').trim();

  if (!v) return null;

  if (/instagram\.com/i.test(v)) return safeUrl(v);

  const handle = v.replace(/^@/, '').trim();

  return /^[\w.]{1,30}$/.test(handle) ? `https://instagram.com/${handle}` : null;
}

/**
 * E.164 (+5541...) → wa.me without the "+", built with `open-zap`. Returns
 * `null` for a missing or invalid number, so callers never see the library's
 * `TypeError`/`RangeError`. Line breaks in `text` become `%0A`.
 */
export function whatsappUrl(e164: null | string | undefined, text?: string): null | string {
  if (!e164 || !isValidPhone(e164)) return null;

  return textMessage({ phone: e164, text });
}

export const telUrl = (e164: null | string | undefined): null | string =>
  e164 ? `tel:${e164}` : null;

export type ReminderMessageChannel = 'email' | 'other' | 'whatsapp';

export interface ReminderMessageFields {
  bcc: null | string;
  body: string;
  channel: ReminderMessageChannel;
  subject: null | string;
}

/**
 * `mailto:` link. Every value goes through `encodeURIComponent` (spaces as
 * `%20`, never `+`) and line breaks become `%0D%0A`, as RFC 6068 asks. BCC
 * addresses keep a literal comma between them. Returns `null` without a
 * recipient, so there is never a broken link.
 */
export function mailtoUrl(opts: {
  bcc?: null | string;
  body?: null | string;
  subject?: null | string;
  to: null | string | undefined;
}): null | string {
  const to = (opts.to ?? '').trim();

  if (!to) return null;

  const bcc = (opts.bcc ?? '')
    .split(/[,;]/)
    .map((a) => a.trim())
    .filter(Boolean)
    .map((a) => encodeURIComponent(a))
    .join(',');
  const body = (opts.body ?? '').replace(/\r?\n/g, '\r\n');
  const params = [
    ['subject', opts.subject ? encodeURIComponent(opts.subject) : ''],
    ['bcc', bcc],
    ['body', body.trim() ? encodeURIComponent(body) : ''],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${v}`);

  return `mailto:${encodeURIComponent(to)}${params.length ? `?${params.join('&')}` : ''}`;
}

export interface ReminderMessageLink {
  kind: 'copy' | 'email' | 'whatsapp';
  /**
   * What the lead lacks to build the link (never both for one channel).
   */
  missing: 'email' | 'phone' | null;
  url: null | string;
}

/**
 * One-click link of a reminder's ready-to-send message, computed from the
 * lead's current phone and e-mail (never stored). `null` when there is no
 * message; `other` only offers copying.
 */
export function reminderMessageLink(
  msg: null | Pick<ReminderMessageFields, 'bcc' | 'body' | 'channel' | 'subject'>,
  lead: { email: null | string | undefined; phoneE164: null | string | undefined },
): null | ReminderMessageLink {
  if (!msg) return null;

  if (msg.channel === 'other') return { kind: 'copy', url: null, missing: null };

  if (msg.channel === 'whatsapp') {
    const url = whatsappUrl(lead.phoneE164, msg.body);

    return { kind: 'whatsapp', url, missing: url ? null : 'phone' };
  }

  const url = mailtoUrl({ to: lead.email, subject: msg.subject, bcc: msg.bcc, body: msg.body });

  return { kind: 'email', url, missing: url ? null : 'email' };
}

/**
 * Reminder as stored (`message*` columns) → the message fields, or `null`.
 */
export function messageOf(r: {
  messageBcc: null | string;
  messageBody: null | string;
  messageChannel: null | ReminderMessageChannel;
  messageSubject: null | string;
}): null | ReminderMessageFields {
  return r.messageChannel && r.messageBody
    ? {
        channel: r.messageChannel,
        body: r.messageBody,
        subject: r.messageSubject,
        bcc: r.messageBcc,
      }
    : null;
}

/**
 * `waLink` / `mailtoLink` of a reminder row, for API responses.
 */
export function messageLinks(
  r: Parameters<typeof messageOf>[0],
  lead: { email: null | string | undefined; phoneE164: null | string | undefined },
): { mailtoLink: null | string; waLink: null | string } {
  const l = reminderMessageLink(messageOf(r), lead);

  return {
    waLink: l?.kind === 'whatsapp' ? l.url : null,
    mailtoLink: l?.kind === 'email' ? l.url : null,
  };
}
