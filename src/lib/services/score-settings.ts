import { eq } from 'drizzle-orm';

import { type Db, schema } from '@/lib/db';
import { computeScore, scoreBand, type ScoreSettings } from '@/lib/score';
import { scoreThresholds, scoreWeights } from '@/lib/validation/settings';

import { DomainError } from './domain-error';
import { saveSetting } from './followup-settings';
import { getScoreSettings } from './leads';

const { leads, niches } = schema;

/**
 * How many leads change band (green/yellow/red) if `next` were in effect
 * instead of what is saved.
 */
export async function previewBandChanges(
  db: Db,
  next: ScoreSettings,
): Promise<{ changed: number; total: number }> {
  const cur = await getScoreSettings(db);
  const rows = await db
    .select({ lead: leads, niche: niches })
    .from(leads)
    .leftJoin(niches, eq(niches.id, leads.nicheId));
  const changed = rows.filter(
    ({ lead, niche }) =>
      scoreBand(lead.score ?? 0, cur.thresholds)
      !== scoreBand(computeScore(lead, niche, next).score, next.thresholds),
  ).length;

  return { changed, total: rows.length };
}

/**
 * Validates and saves weights and thresholds (the change to the leads only
 * takes effect on Recalcular).
 */
export async function saveScoreSettings(db: Db, next: unknown): Promise<void> {
  const s = next as ScoreSettings;
  const weights = scoreWeights.parse(s.weights);
  const thresholds = scoreThresholds.parse(s.thresholds);

  if (thresholds.yellow >= thresholds.green)
    throw new DomainError('INVALID_THRESHOLDS', 'yellowBelowGreen');

  await saveSetting(db, 'score_weights', weights);
  await saveSetting(db, 'score_thresholds', thresholds);
}
