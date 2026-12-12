import { SearchX } from 'lucide-react';
import Link from 'next/link';

import { LeadReminders } from '@/components/reminders/lead-reminders';
import { toReminderView } from '@/components/reminders/view';
import { ScoreBadge, StatusBadge } from '@/components/ui/badge';
import { Disclosure } from '@/components/ui/disclosure';
import { EmptyState } from '@/components/ui/empty-state';
import { Tabs } from '@/components/ui/tabs';
import { type DealDetail } from '@/lib/services/deals';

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
 * reminders in the main column and the unified timeline in a sticky side column
 * that scrolls on its own (from `md`). Below `md` they become two tabs
 * ("Negociação" and "Linha do tempo"); the timeline is rendered once.
 */
export function DealDetailView({
  d,
  today,
}: {
  d: DealDetail;
  /**
   * São Paulo date ("YYYY-MM-DD") the postpone controls are relative to.
   */
  today: string;
}): React.JSX.Element {
  const { deal, stage, lead, niche } = d;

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
          {niche} ·{' '}
          <Link
            href={`/leads/${lead.id}`}
            className="text-primary underline-offset-4 hover:underline"
          >
            Abrir o lead {lead.name}
          </Link>
        </p>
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
        className="md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:items-start md:gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]"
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
            id: 'timeline',
            label: 'Linha do tempo',
            className:
              'flex min-w-0 flex-col gap-3 md:sticky md:top-4 md:max-h-[calc(100dvh-7rem-var(--safe-bottom))] md:rounded-lg md:border md:border-border md:bg-surface-1 md:p-4 lg:top-8 lg:max-h-[calc(100dvh-4rem)]',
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
