import { ArrowLeft } from 'lucide-react';
import { type Metadata } from 'next';
import Link from 'next/link';

import { DealDetailView, DealNotFound } from '@/components/funnel/deal-detail';
import { getDb } from '@/lib/db';
import { spYmd } from '@/lib/followups/business-days';
import { parseBoardFilters } from '@/lib/funnel/board-filters';
import { getDealDetail } from '@/lib/services/deals';

export const metadata: Metadata = { title: 'Negociação' };

/**
 * Full deal page. The board params (`?snoozed=`) ride along only to restore the
 * board through the back link.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<React.JSX.Element> {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const today = spYmd(new Date());
  const d = /^[0-9a-f-]{36}$/i.test(id) ? await getDealDetail(getDb(), id) : null;
  const { includeSnoozed } = parseBoardFilters(sp);
  const back = includeSnoozed ? '/funnel?snoozed=true' : '/funnel';

  return (
    <section className="flex max-w-3xl flex-col gap-4">
      <Link
        href={back}
        className="inline-flex min-h-11 items-center gap-1 self-start text-body text-text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden /> Funil
      </Link>
      {d ? (
        <>
          <h1 className="text-page break-words">{d.deal.title}</h1>
          <DealDetailView d={d} today={today} />
        </>
      ) : (
        <>
          <h1 className="text-page">Negociação</h1>
          <DealNotFound />
        </>
      )}
    </section>
  );
}
