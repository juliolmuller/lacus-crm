import { type ReminderView } from '@/components/reminders/reminder-item';
import { spDateTime } from '@/lib/followups/business-days';
import { type ResumingDeal } from '@/lib/services/dashboard';

/**
 * A resuming deal as the home card shows it (`resumeOn` is "YYYY-MM-DD", São
 * Paulo).
 */
export type ResumeDealView = ResumingDeal;

export type FollowupItem =
  { deal: ResumeDealView; kind: 'resume' } | { kind: 'reminder'; reminder: ReminderView };

/**
 * Merges the reminders and the resume items of one band by date and keeps the
 * first `limit`. A resume item sorts at 00:00 of its date and comes first on a
 * tie with a reminder.
 */
export function mergeFollowupItems(
  reminders: ReminderView[],
  resumes: ResumeDealView[],
  limit = 8,
): FollowupItem[] {
  const keyed: Array<{ item: FollowupItem; order: number; t: number }> = [
    ...resumes.map((deal, i) => ({
      item: { kind: 'resume' as const, deal },
      t: spDateTime(deal.resumeOn, '00:00').getTime(),
      order: i,
    })),
    ...reminders.map((reminder, i) => ({
      item: { kind: 'reminder' as const, reminder },
      t: Date.parse(reminder.dueAt),
      order: resumes.length + i,
    })),
  ];

  return keyed
    .sort((a, b) => a.t - b.t || a.order - b.order)
    .slice(0, limit)
    .map((k) => k.item);
}
