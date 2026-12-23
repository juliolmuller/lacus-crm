'use client';

import { CalendarClock } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useTransition } from 'react';
import { toast } from 'sonner';

import { unsnoozeDealAction } from '@/app/(app)/funnel/actions';
import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { Button, buttonVariants } from '@/components/ui/button';
import { type ResumeDealView } from '@/lib/dashboard/followup-items';

/**
 * Computed follow-up item for a postponed deal about to resume: dashed
 * `--snoozed` border, calendar icon and text, so color is never the only cue.
 */
export function ResumeDealItem({
  d,
  today,
}: {
  d: ResumeDealView;
  today: string;
}): React.JSX.Element {
  const m = useMessages();
  const format = useFormat();
  const router = useRouter();
  const [pending, start] = useTransition();
  const titleId = useId();
  const leadId = useId();
  const describedBy = `${titleId} ${leadId}`;

  const reactivate = (): void =>
    start(async () => {
      const r = await unsnoozeDealAction(d.dealId).catch(() => ({
        ok: false as const,
        error: m.errors.offline,
      }));

      if (!r.ok) {
        toast.error(r.error);

        return;
      }

      toast.success(m.dashboard.resume.reactivated);
      router.refresh();
    });

  return (
    <li
      data-testid="resume-deal"
      className="flex flex-col gap-2 rounded-md border border-dashed border-snoozed bg-surface-2 p-3"
    >
      <div className="flex items-start gap-2">
        <CalendarClock className="mt-0.5 size-4 shrink-0 text-snoozed" aria-hidden />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p id={titleId} className="text-body font-semibold">
            {m.dashboard.resume.title}
          </p>
          <p id={leadId} className="text-body wrap-break-word text-text-muted">
            {d.leadName} · {d.dealTitle}
          </p>
          <p className="text-label font-medium text-snoozed-text">
            {d.resumeOn === today
              ? m.dashboard.resume.today
              : m.dashboard.resume.on(format.resumeDate(d.resumeOn, today))}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link
          href={`/funnel/${d.dealId}`}
          aria-describedby={describedBy}
          className={buttonVariants({ variant: 'secondary', size: 'lg' })}
        >
          {m.dashboard.resume.open}
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="lg"
          loading={pending}
          aria-describedby={describedBy}
          onClick={reactivate}
        >
          {m.dashboard.resume.reactivate}
        </Button>
      </div>
    </li>
  );
}
