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
  it('os valores padrão passam no schema de cada chave', () => {
    for (const key of Object.keys(settingSchemas) as SettingKey[]) {
      expect(() => parseSetting(key, settingDefaults[key])).not.toThrow();
    }
  });

  it('rejeita valores inválidos', () => {
    expect(() => parseSetting('places_daily_budget', -1)).toThrow();
    expect(() => parseSetting('score_weights', { website: 30 })).toThrow();
    expect(() =>
      parseSetting('business_calendar', { extraHolidays: [{ date: '25/12/2026', name: 'x' }] }),
    ).toThrow();
  });

  it('lança SettingError com a chave e os caminhos das issues', () => {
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

  it('valida a cadência de follow-up', () => {
    expect(() => cadence.parse([{ offsetBusinessDays: 2, time: '9:30', title: 'x' }])).toThrow();
    expect(cadence.parse([{ offsetBusinessDays: -1, time: '09:30', title: 'x' }])).toHaveLength(1);
  });
});

describe('status_automation', () => {
  it('tem o padrão: perguntar nas interações, aplicar na etapa', () => {
    expect(settingDefaults.status_automation).toEqual({
      interactionOutbound: 'ask',
      interactionInbound: 'ask',
      stageLeadStatus: 'auto',
    });
  });

  it('rejeita modo desconhecido e campo ausente', () => {
    const d = settingDefaults.status_automation;

    expect(() =>
      parseSetting('status_automation', { ...d, interactionInbound: 'sometimes' }),
    ).toThrow();
    expect(() => parseSetting('status_automation', { interactionOutbound: 'auto' })).toThrow();
    expect(() => parseSetting('status_automation', { ...d, stageLeadStatus: 'x' })).toThrow();
  });
});
