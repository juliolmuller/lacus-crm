import { type schema } from '@/lib/db';
import { messageOf, reminderMessageLink } from '@/lib/leads/links';
import { type ReminderRow } from '@/lib/services/reminders';

import { type ReminderView } from './reminder-item';

type Message = ReminderView['message'];

const messageView = (
  r: Parameters<typeof messageOf>[0],
  lead: { email: null | string; phoneE164: null | string },
): Message => {
  const m = messageOf(r);
  const link = reminderMessageLink(m, lead);

  return m && link ? { ...m, url: link.url, missing: link.missing } : null;
};

/**
 * Database row → what the reminder component receives (dates become ISO).
 */
export const toReminderView = (
  r: typeof schema.reminders.$inferSelect,
  lead: { email: null | string; name: string; phoneE164: null | string },
  whatsapp: null | string = null,
  now = new Date(),
): ReminderView => ({
  id: r.id,
  title: r.title,
  notes: r.notes,
  dueAt: r.dueAt.toISOString(),
  completedAt: r.completedAt?.toISOString() ?? null,
  recordedAt: r.recordedAt?.toISOString() ?? null,
  status: r.status,
  overdue: r.status === 'open' && r.dueAt < now,
  source: r.source,
  syncStatus: r.syncStatus,
  syncError: r.syncError,
  leadId: r.leadId,
  leadName: lead.name,
  whatsapp,
  message: messageView(r, lead),
});

/**
 * List row (join with the lead) → what the reminder component receives.
 */
export const rowToView = (r: ReminderRow, now: Date, whatsapp: null | string): ReminderView => ({
  id: r.id,
  title: r.title,
  notes: r.notes,
  dueAt: r.dueAt.toISOString(),
  completedAt: r.completedAt?.toISOString() ?? null,
  recordedAt: r.recordedAt?.toISOString() ?? null,
  status: r.status,
  overdue: r.status === 'open' && r.dueAt < now,
  source: r.source,
  syncStatus: r.syncStatus,
  syncError: r.syncError,
  leadId: r.leadId,
  leadName: r.leadName,
  whatsapp,
  sessionUrl: r.sessionUrl,
  message: messageView(r, { phoneE164: r.phone, email: r.email }),
});
