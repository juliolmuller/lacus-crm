import { formatWhen } from '@/lib/format';
import { leadToRow } from '@/lib/leads/csv';
import { formatCityNeighborhood } from '@/lib/normalize';
import { type LeadDetail } from '@/lib/services/lead-detail';

import { LeadDataForm } from './lead-data-form';

/**
 * Lead "Dados" panel: the editable form plus the read-only metadata.
 */
export function LeadDataPanel({
  lead,
  niche,
  region,
  niches,
  regions,
}: {
  lead: LeadDetail['lead'];
  niche: LeadDetail['niche'];
  niches: string[];
  region: LeadDetail['region'];
  regions: string[];
}): React.JSX.Element {
  const row = leadToRow(lead, niche, formatCityNeighborhood(region));

  return (
    <LeadDataForm
      key={String(lead.updatedAt)}
      row={row}
      niches={niches}
      regions={regions}
      meta={[
        { label: 'Planilha de origem', value: lead.sourceSheet ?? '' },
        { label: 'Criado em', value: formatWhen(lead.createdAt) },
        { label: 'Atualizado em', value: formatWhen(lead.updatedAt) },
        {
          label: 'Score calculado em',
          value: lead.scoreComputedAt ? formatWhen(lead.scoreComputedAt) : '',
        },
        { label: 'Prioridade', value: lead.priority?.toString() ?? '' },
      ]}
    />
  );
}
