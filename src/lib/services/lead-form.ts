import { type Db } from '@/lib/db';
import { type RowIssueCode } from '@/lib/i18n/messages/row-issues';
import { parseLeadRow } from '@/lib/leads/csv';
import { type RowIssue } from '@/lib/leads/row-error';
import { parseCityNeighborhood } from '@/lib/normalize';

import { type LeadValues, resolveNiche, resolveRegion } from './leads';

export type LeadInput =
  | { issues: RowIssue[]; ok: false }
  | { nicheId?: number; ok: true; regionId?: number; values: LeadValues };

const refuse = (code: RowIssueCode, ...params: string[]): LeadInput => ({
  ok: false,
  issues: [{ code, params }],
});

/**
 * Lead form (field names = spreadsheet headers) → database values. The same
 * converters as the import, so the screen and the CSV never diverge; numbers
 * typed the English way are refused.
 */
export async function prepareLeadInput(db: Db, row: Record<string, string>): Promise<LeadInput> {
  const p = parseLeadRow(row, { typed: true });

  if (p.errors.length) return { ok: false, issues: p.issues };

  let nicheId: number | undefined;
  let regionId: number | undefined;

  if (p.nicheName !== undefined) {
    const n = await resolveNiche(db, p.nicheName);

    if (!n) return refuse('nicheNotRegistered', p.nicheName);

    nicheId = n.id;
  }

  if (p.place !== undefined) {
    const place = parseCityNeighborhood(p.place);

    if (!place) return refuse('placeFormat');

    regionId = (await resolveRegion(db, place)).id;
  }

  const { id: _id, ...values } = p.values;

  return { ok: true, values: values as LeadValues, nicheId, regionId };
}
