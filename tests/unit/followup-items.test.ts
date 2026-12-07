import { describe, expect, it } from 'vitest';

import { type ReminderView } from '@/components/reminders/reminder-item';
import { mergeFollowupItems, type ResumeDealView } from '@/lib/dashboard/followup-items';
import { spDateTime } from '@/lib/followups/business-days';

const rem = (id: string, dueAt: string): ReminderView => ({
  id,
  leadId: 'l',
  leadName: 'Lead',
  title: id,
  notes: null,
  dueAt,
  completedAt: null,
  recordedAt: null,
  overdue: false,
  source: 'rule',
  status: 'open',
  syncError: null,
  syncStatus: 'disabled',
  whatsapp: null,
  message: null,
});
const res = (dealId: string, resumeOn: string): ResumeDealView => ({
  dealId,
  dealTitle: 'Deal',
  leadId: 'l',
  leadName: 'Lead',
  resumeOn,
});
const ids = (items: ReturnType<typeof mergeFollowupItems>): string[] =>
  items.map((i) => (i.kind === 'reminder' ? i.reminder.id : i.deal.dealId));

describe('mergeFollowupItems', () => {
  it('sorts reminders and resume items by date', () => {
    const items = mergeFollowupItems(
      [rem('r1', '2026-11-21T12:00:00Z'), rem('r2', '2026-11-25T12:00:00Z')],
      [res('d1', '2026-11-23')],
    );

    expect(ids(items)).toEqual(['r1', 'd1', 'r2']);
  });

  it('puts the resume item first on a tie with a reminder at 00:00', () => {
    const at = spDateTime('2026-11-21', '00:00').toISOString();

    expect(ids(mergeFollowupItems([rem('r1', at)], [res('d1', '2026-11-21')]))).toEqual([
      'd1',
      'r1',
    ]);
  });

  it('keeps only the first 8', () => {
    const reminders = Array.from({ length: 6 }, (_, i) => rem(`r${i}`, `2026-11-2${i}T12:00:00Z`));
    const resumes = Array.from({ length: 6 }, (_, i) => res(`d${i}`, `2026-11-2${i}`));

    expect(mergeFollowupItems(reminders, resumes)).toHaveLength(8);
  });

  it('handles empty inputs', () => {
    expect(mergeFollowupItems([], [])).toEqual([]);
    expect(ids(mergeFollowupItems([], [res('d1', '2026-11-21')]))).toEqual(['d1']);
  });
});
