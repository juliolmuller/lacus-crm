import { type Metadata } from 'next';
import { redirect } from 'next/navigation';

import { FunnelBoard } from '@/components/funnel/board';
import { SnoozedToggle } from '@/components/funnel/snoozed-toggle';
import { getDb } from '@/lib/db';
import { spYmd } from '@/lib/followups/business-days';
import { parseBoardFilters } from '@/lib/funnel/board-filters';
import { getMessages } from '@/lib/i18n/server';
import { listBoard } from '@/lib/services/deals';

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages();

  return { title: m.funnel.title };
}

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({
  searchParams,
}: {
  searchParams: SP;
}): Promise<React.JSX.Element> {
  const m = await getMessages();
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
        <h1 className="text-page">{m.funnel.title}</h1>
        <SnoozedToggle />
      </div>
      <FunnelBoard stages={stages} cards={cards} snoozedCount={snoozedCount} today={today} />
    </section>
  );
}
