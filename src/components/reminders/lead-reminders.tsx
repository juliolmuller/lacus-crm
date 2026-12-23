'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { createReminderAction } from '@/app/(app)/calendar/actions';
import { useMessages } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Disclosure, useDisclosure } from '@/components/ui/disclosure';
import { Field } from '@/components/ui/field';
import { type SnoozePreset, snoozePresets } from '@/lib/followups/snooze';

import { ReminderItem, type ReminderView } from './reminder-item';
import {
  draftToMessage,
  emptyDraft,
  type MessageDraft,
  ReminderMessageFields,
} from './reminder-message-fields';

/**
 * Quick creation form: title + date shortcuts (+ optional ready message).
 * Inside a `Disclosure` it also offers "Fechar" and collapses after saving.
 */
function NewReminderForm({
  leadId,
  dealId,
}: {
  dealId?: null | string;
  leadId: string;
}): React.JSX.Element {
  const m = useMessages();
  const disclosure = useDisclosure();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [title, setTitle] = useState('Follow-up'); // stored title: the same in both languages
  const [custom, setCustom] = useState('');
  const [withMessage, setWithMessage] = useState(false);
  const [draft, setDraft] = useState<MessageDraft>(emptyDraft);

  useEffect(() => disclosure?.setBusy(pending), [disclosure, pending]);

  const create = (when: { at: string } | SnoozePreset): void =>
    start(async () => {
      const r = await createReminderAction({
        leadId,
        dealId: dealId ?? null,
        title,
        when,
        message: withMessage ? draftToMessage(draft) : null,
      });

      if (!r.ok) {
        toast.error(r.error);

        return;
      }

      toast.success(m.calendar.create.done);
      setCustom('');
      setDraft(emptyDraft);
      setWithMessage(false);
      router.refresh();
      disclosure?.close();
    });

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-surface-1 p-3">
      <Field
        label={m.calendar.create.label}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={200}
      />
      <div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-expanded={withMessage}
          aria-controls="new-reminder-message"
          onClick={() => setWithMessage((v) => !v)}
        >
          {withMessage ? m.calendar.create.removeMessage : m.calendar.create.addMessage}
        </Button>
      </div>
      {withMessage && (
        <div id="new-reminder-message">
          <ReminderMessageFields value={draft} onChange={setDraft} disabled={pending} />
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2">
        {snoozePresets.map((p) => (
          <Button
            key={p}
            type="button"
            size="sm"
            variant="secondary"
            loading={pending}
            onClick={() => create(p)}
          >
            {m.labels.reminderSnooze[p]}
          </Button>
        ))}
        <Field
          label={m.calendar.create.otherDate}
          type="datetime-local"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
        />
        <Button
          type="button"
          size="sm"
          disabled={!custom}
          loading={pending}
          onClick={() => create({ at: custom })}
        >
          {m.calendar.create.submit}
        </Button>
        {disclosure && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={pending}
            onClick={disclosure.close}
          >
            {m.common.close}
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * Reminders of a lead/deal (lead drawer and deal page) with quick creation:
 * title + date shortcuts. `collapsible` (deal page) puts the creation form
 * behind a "Novo lembrete" disclosure; otherwise it is always visible.
 */
export function LeadReminders({
  leadId,
  dealId,
  reminders,
  disabled,
  collapsible,
}: {
  collapsible?: boolean;
  dealId?: null | string;
  disabled?: boolean;
  leadId: string;
  reminders: ReminderView[];
}): React.JSX.Element {
  const m = useMessages();

  return (
    <div className="flex flex-col gap-3">
      {reminders.length ? (
        <ul className="flex flex-col gap-2">
          {reminders.map((r) => (
            <ReminderItem key={r.id} r={r} showLead={false} />
          ))}
        </ul>
      ) : (
        <p className="text-body text-text-muted">{m.calendar.create.noneOpen}</p>
      )}
      {!disabled
        && (collapsible ? (
          <Disclosure label={m.calendar.create.label}>
            <NewReminderForm leadId={leadId} dealId={dealId} />
          </Disclosure>
        ) : (
          <NewReminderForm leadId={leadId} dealId={dealId} />
        ))}
    </div>
  );
}
