'use client';

import Link from 'next/link';

import { CreateDealButton } from '@/components/funnel/create-deal-button';
import { useFormat, useMessages } from '@/components/i18n/i18n-provider';
import { type LeadDetail } from '@/lib/services/lead-detail';

const titleClass = 'truncate text-body font-medium';

/**
 * Lead "Negociação" panel. When `currentDealId` is given (deal page), that deal
 * renders as plain text with a textual marker instead of linking to itself. The
 * open deal (at most one per lead) is listed first; the others keep their
 * order.
 */
export function LeadDealsPanel({
  lead,
  deals,
  currentDealId,
}: {
  currentDealId?: string;
  deals: LeadDetail['deals'];
  lead: Pick<LeadDetail['lead'], 'doNotContact' | 'id'>;
}): React.JSX.Element {
  const m = useMessages();
  const format = useFormat();
  const hasOpenDeal = deals.some(({ deal }) => deal.status === 'open');
  const sorted = [...deals].sort(
    (a, b) => Number(b.deal.status === 'open') - Number(a.deal.status === 'open'),
  );

  return (
    <div className="flex flex-col gap-3">
      {sorted.length ? (
        <ul className="flex flex-col gap-3">
          {sorted.map(({ deal, stage }) => {
            const current = deal.id === currentDealId;

            return (
              <li
                key={deal.id}
                aria-current={current ? 'true' : undefined}
                className={`flex items-center justify-between gap-3 rounded-md border ${current ? 'border-primary' : 'border-border'} bg-surface-2 p-3`}
              >
                <div className="min-w-0">
                  {current ? (
                    <span className={titleClass}>{deal.title}</span>
                  ) : (
                    <Link
                      href={`/funnel/${deal.id}`}
                      className={`${titleClass} text-primary underline-offset-4 hover:underline`}
                    >
                      {deal.title}
                    </Link>
                  )}
                  <p className="text-label text-text-muted">
                    {stage.name} · {m.leads.deals.status[deal.status]}
                    {deal.lostReason ? ` (${deal.lostReason})` : ''}
                    {current ? ` · ${m.leads.deals.current}` : ''}
                  </p>
                </div>
                <span className="tabular text-body">{format.money(deal.value)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-body text-text-muted">{m.leads.deals.empty}</p>
      )}
      {!hasOpenDeal && !lead.doNotContact && (
        <div>
          <CreateDealButton leadId={lead.id} />
        </div>
      )}
    </div>
  );
}
