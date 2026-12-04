import { describe, expect, it } from 'vitest';

import { computeScore, scoreBand, type ScoreLead } from '@/lib/score';
import { settingDefaults } from '@/lib/validation/settings';

const settings = {
  weights: settingDefaults.score_weights,
  thresholds: settingDefaults.score_thresholds,
};
const base: ScoreLead = {
  websiteStatus: 'good',
  mapsRating: null,
  mapsReviews: null,
  hasActiveAds: false,
  instagramActive: false,
  hasWhatsapp: false,
  decisionMakerContact: null,
  strongLocalCompetition: false,
};
const score = (l: Partial<ScoreLead>, ticket: 'high' | 'low' | 'medium' | null = null): number =>
  computeScore({ ...base, ...l }, { ticket }, settings).score;

describe('computeScore', () => {
  it('fictional lead from SPEC 4.6 = 85', () => {
    const r = computeScore(
      {
        websiteStatus: 'social_only',
        mapsRating: 5.0,
        mapsReviews: 83,
        hasActiveAds: false,
        instagramActive: false,
        hasWhatsapp: true,
        decisionMakerContact: null,
        strongLocalCompetition: true,
      },
      { ticket: 'high' },
      settings,
    );

    expect(r.score).toBe(85);
    expect(r.breakdown).toEqual({
      website: 30,
      reputation: 20,
      marketing: 0,
      ticket: 15,
      directContact: 10,
      competition: 10,
    });
  });

  it('rating limit: 3.9 does not score, 4.0 does', () => {
    expect(score({ mapsRating: 3.9, mapsReviews: 50 })).toBe(0);
    expect(score({ mapsRating: '4.0', mapsReviews: 50 })).toBe(20);
  });

  it('review count limit: 19 does not score, 20 does', () => {
    expect(score({ mapsRating: 5, mapsReviews: 19 })).toBe(0);
    expect(score({ mapsRating: 5, mapsReviews: 20 })).toBe(20);
  });

  it('each criterion in isolation', () => {
    expect(score({ websiteStatus: 'none' })).toBe(30);
    expect(score({ websiteStatus: 'bad' })).toBe(30);
    expect(score({ websiteStatus: 'unknown' })).toBe(0);
    expect(score({ hasActiveAds: true })).toBe(15);
    expect(score({ instagramActive: true })).toBe(15);
    expect(score({ hasActiveAds: true, instagramActive: true })).toBe(15);
    expect(score({ hasWhatsapp: true })).toBe(10);
    expect(score({ decisionMakerContact: ' 41 99999-0000 ' })).toBe(10);
    expect(score({ decisionMakerContact: '  ' })).toBe(0);
    expect(score({ strongLocalCompetition: true })).toBe(10);
  });

  it('ticket: high 15, medium 7.5 (rounds to 8), low 0, no niche 0', () => {
    expect(score({}, 'high')).toBe(15);
    expect(score({}, 'medium')).toBe(8);
    expect(score({}, 'low')).toBe(0);
    expect(computeScore(base, null, settings).score).toBe(0);
  });

  it('scales the ticket by the edited weight and clamps to 0..100', () => {
    const w = { ...settings.weights, ticket: 30 };

    expect(computeScore(base, { ticket: 'medium' }, { ...settings, weights: w }).score).toBe(15);

    const all = {
      website: 60,
      reputation: 60,
      marketing: 60,
      ticket: 60,
      directContact: 60,
      competition: 60,
    };

    expect(
      computeScore(
        { ...base, websiteStatus: 'none' },
        { ticket: 'high' },
        { ...settings, weights: all },
      ).score,
    ).toBe(100);
  });

  it('faixas: 70 verde, 69 amarelo, 40 amarelo, 39 vermelho', () => {
    const t = settings.thresholds;

    expect([70, 69, 40, 39].map((n) => scoreBand(n, t))).toEqual(['high', 'mid', 'mid', 'low']);
  });
});
