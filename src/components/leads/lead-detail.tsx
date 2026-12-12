import { AlertTriangle, SearchX } from 'lucide-react';

import { ScoreBadge, StatusBadge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Tabs } from '@/components/ui/tabs';
import { templateValues } from '@/lib/followups/templates';
import { formatWhen } from '@/lib/format';
import { formatCityNeighborhood } from '@/lib/normalize';
import { type LeadDetail as Detail } from '@/lib/services/lead-detail';

import { LeadDataPanel } from './lead-data-panel';
import { LeadDealsPanel } from './lead-deals-panel';
import { LeadInteractionsPanel } from './lead-interactions-panel';
import { LeadRemindersPanel } from './lead-reminders-panel';
import { LeadSummaryPanel } from './lead-summary-panel';
import { QuickActions } from './quick-actions';

const when = formatWhen;

export function LeadNotFound(): React.JSX.Element {
  return (
    <EmptyState icon={SearchX} title="Lead não encontrado">
      Ele pode ter sido excluído.
    </EmptyState>
  );
}

/**
 * Lead content (drawer and full page): header, quick actions and the 5 abas.
 * The panels live in their own files (`lead-*-panel.tsx`) and are shared with
 * the deal page.
 */
export function LeadDetail({
  d,
  niches,
  regions,
}: {
  d: Detail;
  niches: string[];
  regions: string[];
}): React.JSX.Element {
  const { lead, niche, region } = d;
  const place = formatCityNeighborhood(region);
  const openDealId = d.deals.find(({ deal }) => deal.status === 'open')?.deal.id ?? null;
  const hasOpenDeal = openDealId !== null;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ScoreBadge score={lead.score} />
          <StatusBadge status={lead.contactStatus} />
        </div>
        <h1 className="text-page break-words">{lead.name}</h1>
        <p className="text-body text-text-muted">
          {niche.name} · {place}
        </p>
      </header>
      {lead.doNotContact && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 text-body"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          <span>
            <strong>Não contatar.</strong> {lead.doNotContactReason}
            {lead.doNotContactAt ? ` (${when(lead.doNotContactAt)})` : ''}
          </span>
        </div>
      )}
      <QuickActions
        lead={{
          id: lead.id,
          name: lead.name,
          mapsUrl: lead.mapsUrl,
          phoneE164: lead.phoneE164,
          instagram: lead.instagram,
          pitch: lead.pitch,
          sessionUrl: lead.sessionUrl,
          doNotContact: lead.doNotContact,
          hasOpenDeal,
          contacted: lead.lastContactAt !== null,
        }}
        templates={d.templates.map((t) => ({ id: t.id, key: t.key, name: t.name, body: t.body }))}
        values={templateValues(lead, niche, region, d.profile)}
      />
      <Tabs
        label="Seções do lead"
        tabs={[
          {
            id: 'resumo',
            label: 'Resumo',
            panel: <LeadSummaryPanel lead={lead} weights={d.settings.weights} />,
          },
          {
            id: 'interacoes',
            label: `Interações (${d.interactions.length})`,
            panel: <LeadInteractionsPanel leadId={lead.id} interactions={d.interactions} />,
          },
          {
            id: 'negociacao',
            label: 'Negociação',
            panel: <LeadDealsPanel lead={lead} deals={d.deals} />,
          },
          {
            id: 'lembretes',
            label: 'Lembretes',
            panel: <LeadRemindersPanel lead={lead} reminders={d.reminders} dealId={openDealId} />,
          },
          {
            id: 'dados',
            label: 'Dados',
            panel: (
              <LeadDataPanel
                lead={lead}
                niche={niche}
                region={region}
                niches={niches}
                regions={regions}
              />
            ),
          },
        ]}
      />
    </div>
  );
}
