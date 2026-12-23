import { LeadReminders } from '@/components/reminders/lead-reminders';
import { toReminderView } from '@/components/reminders/view';
import { getFormat, getMessages } from '@/lib/i18n/server';
import { type LeadDetail } from '@/lib/services/lead-detail';

/**
 * Lead "Lembretes" panel: open reminders (editable) plus the last closed ones.
 * `dealId` is the deal new reminders attach to; the host decides it.
 */
export async function LeadRemindersPanel({
  lead,
  reminders,
  dealId,
}: {
  dealId: null | string;
  lead: Pick<LeadDetail['lead'], 'doNotContact' | 'email' | 'id' | 'name' | 'phoneE164'>;
  reminders: LeadDetail['reminders'];
}): Promise<React.JSX.Element> {
  const m = await getMessages();
  const format = await getFormat();
  const closed = reminders.filter((r) => r.status !== 'open').slice(0, 10);

  return (
    <div className="flex flex-col gap-4">
      <LeadReminders
        leadId={lead.id}
        dealId={dealId}
        reminders={reminders.filter((r) => r.status === 'open').map((r) => toReminderView(r, lead))}
        disabled={lead.doNotContact}
      />
      {closed.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-label text-text-muted">{m.leads.closedReminders.title}</h3>
          <ul className="flex flex-col gap-1">
            {closed.map((r) => (
              <li key={r.id} className="flex justify-between gap-3 text-body text-text-muted">
                <span>{r.title}</span>
                <span>
                  {format.dateTime(r.dueAt)} ·{' '}
                  {r.status === 'done'
                    ? m.leads.closedReminders.done
                    : m.leads.closedReminders.canceled}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
