import Link from 'next/link';

import { ScoreBadge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { getMessages } from '@/lib/i18n/server';
import { type BestNext } from '@/lib/services/dashboard';

import { Empty, Panel } from './panel';

/**
 * Top 5 to approach. "Abordar" opens the lead (WhatsApp with a template and
 * "Registrar como abordado").
 */
export async function BestNextCard({ leads }: { leads: BestNext }): Promise<React.JSX.Element> {
  const m = await getMessages();

  return (
    <Panel title={m.dashboard.bestNext.title}>
      {leads.length ? (
        <ul className="flex flex-col divide-y divide-border">
          {leads.map((l) => (
            <li key={l.id} className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
              <ScoreBadge score={l.score} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-medium">{l.name}</p>
                <p className="truncate text-label text-text-muted">
                  {l.niche} · {l.region}
                  {l.priority !== null ? ` · ${m.dashboard.bestNext.priority(l.priority)}` : ''}
                </p>
              </div>
              <Link
                href={`/leads?lead=${l.id}`}
                aria-label={m.dashboard.bestNext.approachLead(l.name)}
                className={buttonVariants({ size: 'sm' })}
              >
                {m.dashboard.bestNext.approach}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{m.dashboard.bestNext.empty}</Empty>
      )}
    </Panel>
  );
}
