import { type Metadata } from 'next';
import { redirect } from 'next/navigation';

import { FunnelBoard } from '@/components/funnel/board';
import { SnoozedToggle } from '@/components/funnel/snoozed-toggle';
import { getDb } from '@/lib/db';
import { spYmd } from '@/lib/followups/business-days';
import { parseBoardFilters } from '@/lib/funnel/board-filters';
import { listBoard } from '@/lib/services/deals';

export const metadata: Metadata = { title: 'Funil' };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({
  searchParams,
}: {
  searchParams: SP;
}): Promise<React.JSX.Element> {
  const sp = await searchParams;
  // Legacy `?deal=` links (history, bookmarks, old notifications); other params are dropped.
  const deal = Array.isArray(sp.deal) ? sp.deal[0] : sp.deal;

  if (deal) redirect(`/funnel/${encodeURIComponent(deal)}`);

  const { includeSnoozed } = parseBoardFilters(sp);
  const today = spYmd(new Date()); // one date for the query and the cards, even across midnight
  const { stages, cards, snoozedCount } = await listBoard(getDb(), { includeSnoozed, today });

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-page">Funil</h1>
        <SnoozedToggle />
      </div>
      <FunnelBoard stages={stages} cards={cards} snoozedCount={snoozedCount} today={today} />
    </section>
  );
}
