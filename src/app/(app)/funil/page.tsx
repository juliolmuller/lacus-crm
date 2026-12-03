import { type Metadata } from 'next';
import { Suspense } from 'react';

import { FunnelBoard } from '@/components/funnel/board';
import { DealDetailView, DealNotFound } from '@/components/funnel/deal-detail';
import { SnoozedToggle } from '@/components/funnel/snoozed-toggle';
import { UrlDrawer } from '@/components/ui/url-drawer';
import { getDb } from '@/lib/db';
import { spYmd } from '@/lib/followups/business-days';
import { parseBoardFilters } from '@/lib/funnel/board-filters';
import { getDealDetail, listBoard } from '@/lib/services/deals';

export const metadata: Metadata = { title: 'Funil' };

type SP = Promise<Record<string, string | string[] | undefined>>;

async function Drawer({ id, today }: { id: string; today: string }): Promise<React.JSX.Element> {
  const d = await getDealDetail(getDb(), id);

  return (
    <UrlDrawer param="deal" title={d?.deal.title ?? 'Negociação'}>
      {d ? <DealDetailView d={d} today={today} /> : <DealNotFound />}
    </UrlDrawer>
  );
}

export default async function Page({
  searchParams,
}: {
  searchParams: SP;
}): Promise<React.JSX.Element> {
  const sp = await searchParams;
  const { deal } = sp;
  const { includeSnoozed } = parseBoardFilters(sp);
  const today = spYmd(new Date()); // one date for the query and the cards, even across midnight
  const { stages, cards, snoozedCount } = await listBoard(getDb(), { includeSnoozed, today });

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-page">Funil</h1>
        <SnoozedToggle />
      </div>
      <FunnelBoard
        stages={stages}
        cards={cards}
        snoozedCount={snoozedCount}
        today={today}
        drawerOpen={typeof deal === 'string'}
      />
      {typeof deal === 'string' && (
        <Suspense>
          <Drawer id={deal} today={today} />
        </Suspense>
      )}
    </section>
  );
}
