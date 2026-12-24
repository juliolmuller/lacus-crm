import { getFormat, getMessages } from '@/lib/i18n/server';
import { type ScoreBreakdown as Breakdown } from '@/lib/score';
import { type LeadDetail } from '@/lib/services/lead-detail';

import { ScoreBreakdown } from './score-breakdown';

function Fact({
  label,
  children,
}: {
  children: React.ReactNode;
  label: string;
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-label text-text-muted">{label}</dt>
      <dd className="text-body break-words">{children || '—'}</dd>
    </div>
  );
}

const Block = ({
  title,
  text,
}: {
  text: null | string;
  title: string;
}): null | React.JSX.Element =>
  text ? (
    <section className="flex flex-col gap-1">
      <h3 className="text-label text-text-muted">{title}</h3>
      <p className="text-body whitespace-pre-line">{text}</p>
    </section>
  ) : null;

/**
 * Lead "Resumo" panel: score breakdown, key facts and the pitch/business
 * blocks.
 */
export async function LeadSummaryPanel({
  lead,
  weights,
}: {
  lead: LeadDetail['lead'];
  weights: LeadDetail['settings']['weights'];
}): Promise<React.JSX.Element> {
  const m = await getMessages();
  const format = await getFormat();

  return (
    <div className="flex flex-col gap-5">
      <ScoreBreakdown
        score={lead.score}
        breakdown={lead.scoreBreakdown as Breakdown | null}
        weights={weights}
      />
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Fact label={m.labels.leadField.phone}>{lead.phone}</Fact>
        <Fact label={m.labels.leadField.hasWhatsapp}>
          {lead.hasWhatsapp ? m.leads.yes : m.leads.no}
        </Fact>
        <Fact label={m.leads.summary.website}>
          {m.labels.site[lead.websiteStatus ?? 'unknown']}
        </Fact>
        <Fact label={m.labels.leadField.origin}>{m.labels.origin[lead.origin]}</Fact>
        <Fact label={m.labels.leadField.instagram}>{lead.instagram}</Fact>
        <Fact label={m.labels.leadField.mapsRating}>
          {lead.mapsRating
            ? m.leads.summary.rating(format.rating(lead.mapsRating), lead.mapsReviews ?? 0)
            : null}
        </Fact>
        <Fact label={m.labels.leadField.nextAction}>{lead.nextAction}</Fact>
        <Fact label={m.leads.summary.lastContact}>
          {lead.lastContactAt ? format.date(lead.lastContactAt) : null}
        </Fact>
        <Fact label={m.leads.summary.priority}>{lead.priority}</Fact>
        <Fact label={m.leads.summary.proposalValue}>
          {lead.proposalValue ? format.money(lead.proposalValue) : null}
        </Fact>
      </dl>
      <Block title={m.labels.leadField.pitch} text={lead.pitch} />
      <Block title={m.labels.leadField.businessSummary} text={lead.businessSummary} />
      <Block title={m.labels.leadField.digitalSignals} text={lead.digitalSignals} />
      <Block title={m.labels.leadField.notes} text={lead.notes} />
    </div>
  );
}
