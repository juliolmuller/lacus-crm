import { SearchX } from 'lucide-react';
import Link from 'next/link';

import { LeadDataPanel } from '@/components/leads/lead-data-panel';
import { LeadDealsPanel } from '@/components/leads/lead-deals-panel';
import { LeadSummaryPanel } from '@/components/leads/lead-summary-panel';
import { LeadReminders } from '@/components/reminders/lead-reminders';
import { toReminderView } from '@/components/reminders/view';
import { ScoreBadge, StatusBadge } from '@/components/ui/badge';
import { Disclosure } from '@/components/ui/disclosure';
import { EmptyState } from '@/components/ui/empty-state';
import { Tabs } from '@/components/ui/tabs';
import { type DealDetail } from '@/lib/services/deals';
import { type LeadDetail } from '@/lib/services/lead-detail';

import { DealForm } from './deal-form';
import { DealSnoozeControls } from './deal-snooze-controls';
import { InteractionForm } from './interaction-form';
import { SessionLink } from './session-link';
import { DealTimeline } from './timeline';

export const DealNotFound = (): React.JSX.Element => (
  <EmptyState icon={SearchX} title="Negociação não encontrada">
    Ela pode ter sido excluída junto com o lead.
  </EmptyState>
);

const statusLabel = { open: 'Aberta', won: 'Ganha', lost: 'Perdida' } as const;

/**
 * Deal page content: the header on top, then the data, new interaction and
 * reminders in the main column, followed by the embedded lead (Resumo, Dados,
 * Negociações), and the unified timeline in a fixed side column that fills the
 * viewport height and scrolls on its own (from `md`). Below `md` they become
 * three tabs ("Negociação", "Lead" and "Linha do tempo"); the timeline is
 * rendered once. Lead interactions and reminders are not repeated: the timeline
 * and the reminders section already cover them.
 */
export function DealDetailView({
  d,
  lead: leadDetail,
  niches,
  regions,
  today,
}: {
  d: DealDetail;
  lead: LeadDetail;
  niches: string[];
  regions: string[];
  /**
   * São Paulo date ("YYYY-MM-DD") the postpone controls are relative to.
   */
  today: string;
}): React.JSX.Element {
  const { deal, stage, lead, niche } = d;
  const { region } = leadDetail;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ScoreBadge score={lead.score} />
          <StatusBadge status={lead.contactStatus} />
          <span className="text-label text-text-muted">
            {stage.name} · {statusLabel[deal.status]}
            {deal.lostReason ? ` (${deal.lostReason})` : ''}
          </span>
        </div>
        <p className="text-body text-text-muted">
          {niche} · {lead.name}
        </p>
        <Link
          href={`/leads/${lead.id}`}
          className="inline-flex min-h-11 items-center self-start text-label text-primary underline-offset-4 hover:underline"
        >
          Abrir ficha completa
        </Link>
        <SessionLink leadId={lead.id} url={lead.sessionUrl} />
        {deal.status === 'open' && (
          <DealSnoozeControls
            dealId={deal.id}
            title={deal.title}
            snoozedUntil={deal.snoozedUntil}
            today={today}
          />
        )}
      </header>
      <Tabs
        label="Seções da negociação"
        columnsFrom="md"
        className="md:gap-6"
        tabs={[
          {
            id: 'deal',
            label: 'Negociação',
            className: 'flex max-w-3xl min-w-0 flex-col gap-5',
            panel: (
              <>
                <section aria-labelledby="deal-data" className="flex flex-col gap-3">
                  <h2 id="deal-data" className="text-section">
                    Dados
                  </h2>
                  <DealForm key={String(deal.updatedAt)} id={deal.id} deal={deal} />
                </section>
                <section aria-labelledby="deal-new" className="flex flex-col gap-3">
                  <h2 id="deal-new" className="text-section">
                    Nova interação
                  </h2>
                  <Disclosure label="Registrar interação" disabled={lead.doNotContact}>
                    <InteractionForm
                      leadId={lead.id}
                      disabled={lead.doNotContact}
                      submitLabel="Salvar interação"
                    />
                  </Disclosure>
                </section>
                <section aria-labelledby="deal-reminders" className="flex flex-col gap-3">
                  <h2 id="deal-reminders" className="text-section">
                    Lembretes
                  </h2>
                  <LeadReminders
                    collapsible
                    leadId={lead.id}
                    dealId={deal.status === 'open' ? deal.id : null}
                    reminders={d.openReminders.map((r) => toReminderView(r, lead))}
                    disabled={lead.doNotContact}
                  />
                </section>
              </>
            ),
          },
          {
            id: 'lead',
            label: 'Lead',
            className: 'flex max-w-3xl min-w-0 flex-col gap-3',
            panel: (
              <section aria-labelledby="deal-lead" className="flex flex-col gap-3">
                <h2 id="deal-lead" className="text-section">
                  Lead
                </h2>
                <Tabs
                  label="Seções do lead"
                  tabs={[
                    {
                      id: 'resumo',
                      label: 'Resumo',
                      panel: (
                        <LeadSummaryPanel
                          lead={leadDetail.lead}
                          weights={leadDetail.settings.weights}
                        />
                      ),
                    },
                    {
                      id: 'dados',
                      label: 'Dados',
                      panel: (
                        <LeadDataPanel
                          lead={leadDetail.lead}
                          niche={leadDetail.niche}
                          region={region}
                          niches={niches}
                          regions={regions}
                        />
                      ),
                    },
                    {
                      id: 'negociacoes',
                      label: 'Negociações',
                      panel: (
                        <LeadDealsPanel
                          lead={leadDetail.lead}
                          deals={leadDetail.deals}
                          currentDealId={deal.id}
                        />
                      ),
                    },
                  ]}
                />
              </section>
            ),
          },
          {
            id: 'timeline',
            label: 'Linha do tempo',
            // Fixed from `md`, anchored to the content area of the shell in
            // src/app/(app)/layout.tsx: top 4.5rem = mobile header (h-14) + main p-4,
            // bottom 5rem + safe area = main bottom padding that clears the bottom nav,
            // right 1rem = main p-4; from `lg` there is no header or nav and p-8 gives 2rem.
            // `main` reserves the width through `data-side-panel`; keep both in sync.
            className:
              'flex min-w-0 flex-col gap-3 md:fixed md:top-[4.5rem] md:right-4 md:bottom-[calc(5rem+var(--safe-bottom))] md:z-10 md:w-80 md:rounded-lg md:border md:border-border md:bg-surface-1 md:p-4 lg:top-8 lg:right-8 lg:bottom-8 xl:w-[26rem]',
            panel: (
              <>
                <h2 id="deal-timeline" className="text-section">
                  Linha do tempo
                </h2>
                <div
                  role="region"
                  aria-labelledby="deal-timeline"
                  // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- scrollable region: keyboard users need focus to scroll it; the global :focus-visible ring applies
                  tabIndex={0}
                  data-side-panel
                  className="min-h-0 flex-1 rounded-md md:overflow-y-auto"
                >
                  <DealTimeline items={d.timeline} />
                </div>
              </>
            ),
          },
        ]}
      />
    </div>
  );
}
