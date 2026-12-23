import { getFormat, getMessages } from '@/lib/i18n/server';
import { leadToRow } from '@/lib/leads/csv';
import { formatCityNeighborhood } from '@/lib/normalize';
import { type LeadDetail } from '@/lib/services/lead-detail';

import { LeadDataForm } from './lead-data-form';

/**
 * Lead "Dados" panel: the editable form plus the read-only metadata.
 */
export async function LeadDataPanel({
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
}): Promise<React.JSX.Element> {
  const m = await getMessages();
  const format = await getFormat();
  const row = leadToRow(lead, niche, formatCityNeighborhood(region));

  return (
    <LeadDataForm
      key={String(lead.updatedAt)}
      row={row}
      niches={niches}
      regions={regions}
      meta={[
        { label: m.leads.data.sourceSheet, value: lead.sourceSheet ?? '' },
        { label: m.leads.data.createdAt, value: format.dateTime(lead.createdAt) },
        { label: m.leads.data.updatedAt, value: format.dateTime(lead.updatedAt) },
        {
          label: m.leads.data.scoredAt,
          value: lead.scoreComputedAt ? format.dateTime(lead.scoreComputedAt) : '',
        },
        { label: m.leads.data.priority, value: lead.priority?.toString() ?? '' },
      ]}
    />
  );
}
