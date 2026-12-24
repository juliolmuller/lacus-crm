'use client';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Field, SelectField, TextareaField } from '@/components/ui/field';
import { MESSAGE_BODY_MAX, MESSAGE_SUBJECT_MAX } from '@/lib/validation/reminder-message';

export type MessageChannelChoice = '' | 'email' | 'other' | 'whatsapp';

/**
 * Form state of the ready-to-send message; `channel: ''` is "Nenhuma".
 */
export interface MessageDraft {
  bcc: string;
  body: string;
  channel: MessageChannelChoice;
  subject: string;
}

export const emptyDraft: MessageDraft = { channel: '', body: '', subject: '', bcc: '' };

export const draftFrom = (
  m: {
    bcc: null | string;
    body: string;
    channel: 'email' | 'other' | 'whatsapp';
    subject: null | string;
  } | null,
): MessageDraft =>
  m ? { channel: m.channel, body: m.body, subject: m.subject ?? '', bcc: m.bcc ?? '' } : emptyDraft;

/**
 * Draft → what the Server Actions take (`null` clears or omits the message).
 */
export const draftToMessage = (
  d: MessageDraft,
): {
  bcc: string;
  body: string;
  channel: 'email' | 'other' | 'whatsapp';
  subject: string;
} | null =>
  d.channel ? { channel: d.channel, body: d.body, subject: d.subject, bcc: d.bcc } : null;

/**
 * Optional "Mensagem pronta" fieldset of a reminder: channel, text and, for
 * e-mail, subject and BCC. The CRM only builds the link; nothing is sent.
 */
export function ReminderMessageFields({
  value,
  onChange,
  disabled,
}: {
  /**
   * Locks the fields while the reminder is being saved, so a late edit is not
   * lost when the form resets.
   */
  disabled?: boolean;
  onChange: (v: MessageDraft) => void;
  value: MessageDraft;
}): React.JSX.Element {
  const m = useMessages();
  const set = (patch: Partial<MessageDraft>): void => onChange({ ...value, ...patch });

  return (
    <fieldset
      disabled={disabled}
      className="flex flex-col gap-3 rounded-md border border-border p-3"
    >
      <legend className="px-1 text-label text-text-muted">{m.calendar.message.legend}</legend>
      <SelectField
        label={m.calendar.message.channel}
        value={value.channel}
        onChange={(e) => set({ channel: e.target.value as MessageChannelChoice })}
      >
        <option value="">{m.calendar.message.none}</option>
        <option value="whatsapp">{m.calendar.message.channels.whatsapp}</option>
        <option value="email">{m.calendar.message.channels.email}</option>
        <option value="other">{m.calendar.message.channels.other}</option>
      </SelectField>
      {value.channel && (
        <>
          <TextareaField
            label={m.calendar.message.body}
            lang="pt-BR"
            value={value.body}
            onChange={(e) => set({ body: e.target.value })}
            maxLength={MESSAGE_BODY_MAX}
            rows={5}
            required
            help={m.calendar.message.bodyHelp}
          />
          {value.channel === 'email' && (
            <>
              <Field
                label={m.calendar.message.subject}
                lang="pt-BR"
                value={value.subject}
                onChange={(e) => set({ subject: e.target.value })}
                maxLength={MESSAGE_SUBJECT_MAX}
              />
              <Field
                label={m.calendar.message.bcc}
                value={value.bcc}
                onChange={(e) => set({ bcc: e.target.value })}
                help={m.calendar.message.bccHelp}
              />
            </>
          )}
        </>
      )}
    </fieldset>
  );
}
