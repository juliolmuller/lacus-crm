import { type schema } from '@/lib/db';
import { type ReminderRow } from '@/lib/services/reminders';

import { type ReminderView } from './reminder-item';

/**
 * Database row → what the reminder component receives (dates become ISO).
 */
export const toReminderView = (
  r: typeof schema.reminders.$inferSelect,
  leadName: string,
  whatsapp: null | string = null,
  now = new Date(),
): ReminderView => ({
  id: r.id,
  title: r.title,
  notes: r.notes,
  dueAt: r.dueAt.toISOString(),
  status: r.status,
  overdue: r.status === 'open' && r.dueAt < now,
  source: r.source,
  syncStatus: r.syncStatus,
  syncError: r.syncError,
  leadId: r.leadId,
  leadName,
  whatsapp,
});

/**
 * List row (join with the lead) → what the reminder component receives.
 */
export const rowToView = (r: ReminderRow, now: Date, whatsapp: null | string): ReminderView => ({
  id: r.id,
  title: r.title,
  notes: r.notes,
  dueAt: r.dueAt.toISOString(),
  status: r.status,
  overdue: r.status === 'open' && r.dueAt < now,
  source: r.source,
  syncStatus: r.syncStatus,
  syncError: r.syncError,
  leadId: r.leadId,
  leadName: r.leadName,
  whatsapp,
  sessionUrl: r.sessionUrl,
});
