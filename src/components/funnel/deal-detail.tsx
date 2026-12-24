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
import { getMessages } from '@/lib/i18n/server';
import { type DealDetail } from '@/lib/services/deals';
import { type LeadDetail } from '@/lib/services/lead-detail';

import { DealForm } from './deal-form';
import { DealSnoozeControls } from './deal-snooze-controls';
import { InteractionForm } from './interaction-form';
import { SessionLink } from './session-link';
import { DealTimeline } from './timeline';

export async function DealNotFound(): Promise<React.JSX.Element> {
  const m = await getMessages();

  return (
    <EmptyState icon={SearchX} title={m.funnel.detail.notFound}>
      {m.funnel.detail.notFoundHint}
    </EmptyState>
  );
}

/**
 * Deal page content: the header on top (with the interaction trigger and its
 * inline form), then the data and reminders in the main column, followed by the
 * embedded lead (Resumo, Dados, Negociações), and the unified timeline in a
 * fixed side column that fills the viewport height and scrolls on its own (from
 * `md`). Below `md` they become three tabs ("Negociação", "Lead" and "Linha do
 * tempo"); the timeline is rendered once. Lead interactions and reminders are
 * not repeated: the timeline and the reminders section already cover them.
 */
export async function DealDetailView({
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
}): Promise<React.JSX.Element> {
  const m = await getMessages();
  const { deal, stage, lead, niche } = d;
  const { region } = leadDetail;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ScoreBadge score={lead.score} />
          <StatusBadge status={lead.contactStatus} />
          <span className="text-label text-text-muted">
            {stage.name} · {m.funnel.detail.status[deal.status]}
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
          {m.funnel.detail.openLead}
        </Link>
        <SessionLink leadId={lead.id} url={lead.sessionUrl} />
        <Disclosure
          label={m.funnel.interaction.log}
          disabled={lead.doNotContact}
          className="max-w-3xl"
          actions={
            deal.status === 'open' ? (
              <DealSnoozeControls
                dealId={deal.id}
                title={deal.title}
                snoozedUntil={deal.snoozedUntil}
                today={today}
              />
            ) : undefined
          }
        >
          <InteractionForm
            leadId={lead.id}
            disabled={lead.doNotContact}
            submitLabel={m.funnel.interaction.save}
          />
        </Disclosure>
      </header>
      <Tabs
        label={m.funnel.detail.sections}
        columnsFrom="md"
        className="md:gap-6"
        tabs={[
          {
            id: 'deal',
            label: m.funnel.deal,
            className: 'flex max-w-3xl min-w-0 flex-col gap-5',
            panel: (
              <>
                <section aria-labelledby="deal-data" className="flex flex-col gap-3">
                  <h2 id="deal-data" className="text-section">
                    {m.funnel.detail.data}
                  </h2>
                  <DealForm key={String(deal.updatedAt)} id={deal.id} deal={deal} />
                </section>
                <section aria-labelledby="deal-reminders" className="flex flex-col gap-3">
                  <h2 id="deal-reminders" className="text-section">
                    {m.funnel.detail.reminders}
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
            label: m.funnel.detail.lead,
            className: 'flex max-w-3xl min-w-0 flex-col gap-3',
            panel: (
              <section aria-labelledby="deal-lead" className="flex flex-col gap-3">
                <h2 id="deal-lead" className="text-section">
                  {m.funnel.detail.lead}
                </h2>
                <Tabs
                  label={m.funnel.detail.leadSections}
                  tabs={[
                    {
                      id: 'resumo',
                      label: m.funnel.detail.summary,
                      panel: (
                        <LeadSummaryPanel
                          lead={leadDetail.lead}
                          weights={leadDetail.settings.weights}
                        />
                      ),
                    },
                    {
                      id: 'dados',
                      label: m.funnel.detail.data,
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
                      label: m.funnel.detail.deals,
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
            label: m.funnel.detail.timeline,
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
                  {m.funnel.detail.timeline}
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
