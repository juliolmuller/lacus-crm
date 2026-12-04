import { describe, expect, it } from 'vitest';

import { cadence } from '@/lib/validation/followups';
import {
  parseSetting,
  settingDefaults,
  SettingError,
  type SettingKey,
  settingSchemas,
} from '@/lib/validation/settings';

describe('settings', () => {
  it('the default values pass each key schema', () => {
    for (const key of Object.keys(settingSchemas) as SettingKey[]) {
      expect(() => parseSetting(key, settingDefaults[key])).not.toThrow();
    }
  });

  it('rejects invalid values', () => {
    expect(() => parseSetting('places_daily_budget', -1)).toThrow();
    expect(() => parseSetting('score_weights', { website: 30 })).toThrow();
    expect(() =>
      parseSetting('business_calendar', { extraHolidays: [{ date: '25/12/2026', name: 'x' }] }),
    ).toThrow();
  });

  it('throws SettingError with the key and the issue paths', () => {
    const legacy = {
      ...settingDefaults.score_thresholds,
      ticketPoints: { alto: 15, medio: 7.5, baixo: 0 },
    };

    let err: unknown;

    try {
      parseSetting('score_thresholds', legacy);
    } catch (e) {
      err = e;
    }

    expect(err).toBeInstanceOf(SettingError);
    expect((err as SettingError).key).toBe('score_thresholds');
    expect((err as SettingError).issues[0]?.path[0]).toBe('ticketPoints');
  });

  it('validates the follow-up cadence', () => {
    expect(() => cadence.parse([{ offsetBusinessDays: 2, time: '9:30', title: 'x' }])).toThrow();
    expect(cadence.parse([{ offsetBusinessDays: -1, time: '09:30', title: 'x' }])).toHaveLength(1);
  });
});

describe('status_automation', () => {
  it('has the default: ask on interactions, apply on the stage', () => {
    expect(settingDefaults.status_automation).toEqual({
      interactionOutbound: 'ask',
      interactionInbound: 'ask',
      stageLeadStatus: 'auto',
    });
  });

  it('rejects an unknown mode and a missing field', () => {
    const d = settingDefaults.status_automation;

    expect(() =>
      parseSetting('status_automation', { ...d, interactionInbound: 'sometimes' }),
    ).toThrow();
    expect(() => parseSetting('status_automation', { interactionOutbound: 'auto' })).toThrow();
    expect(() => parseSetting('status_automation', { ...d, stageLeadStatus: 'x' })).toThrow();
  });
});
