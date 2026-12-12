import { formatMoney } from '@/lib/format';
import { formatDate, spDate } from '@/lib/leads/csv';
import { originLabel, siteLabel } from '@/lib/leads/labels';
import { type ScoreBreakdown as Breakdown } from '@/lib/score';
import { type LeadDetail } from '@/lib/services/lead-detail';

import { ScoreBreakdown } from './score-breakdown';

const money = formatMoney;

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
export function LeadSummaryPanel({
  lead,
  weights,
}: {
  lead: LeadDetail['lead'];
  weights: LeadDetail['settings']['weights'];
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-5">
      <ScoreBreakdown
        score={lead.score}
        breakdown={lead.scoreBreakdown as Breakdown | null}
        weights={weights}
      />
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Fact label="Telefone">{lead.phone}</Fact>
        <Fact label="WhatsApp">{lead.hasWhatsapp ? 'Sim' : 'Não'}</Fact>
        <Fact label="Site">{siteLabel[lead.websiteStatus ?? 'unknown']}</Fact>
        <Fact label="Origem">{originLabel[lead.origin]}</Fact>
        <Fact label="Instagram">{lead.instagram}</Fact>
        <Fact label="Nota no Maps">
          {lead.mapsRating
            ? `${Number(lead.mapsRating).toFixed(1)} (${lead.mapsReviews ?? 0} avaliações)`
            : null}
        </Fact>
        <Fact label="Próxima ação">{lead.nextAction}</Fact>
        <Fact label="Último contato">
          {lead.lastContactAt ? formatDate(spDate(lead.lastContactAt)) : null}
        </Fact>
        <Fact label="Prioridade">{lead.priority}</Fact>
        <Fact label="Valor da proposta">
          {lead.proposalValue ? money(lead.proposalValue) : null}
        </Fact>
      </dl>
      <Block title="Argumento de abordagem" text={lead.pitch} />
      <Block title="Resumo do negócio" text={lead.businessSummary} />
      <Block title="Sinais de interesse digital" text={lead.digitalSignals} />
      <Block title="Observações" text={lead.notes} />
    </div>
  );
}
