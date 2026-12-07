import { describe, expect, it } from 'vitest';

import { decrypt, encrypt } from '@/lib/crypto';
import {
  addBusinessDays,
  businessDaysBetween,
  easterSunday,
  holidaysOf,
  isBusinessDay,
  spDateTime,
  spYmd,
} from '@/lib/followups/business-days';
import { planFollowups, type PlannedReminder, type RuleRow } from '@/lib/followups/engine';
import { backoffMinutes, snoozeDue } from '@/lib/followups/snooze';
import { greeting, renderTemplate } from '@/lib/followups/templates';
import { isInvalidGrant } from '@/lib/google/calendar-api';
import { buildEvent } from '@/lib/google/event';
import { completionSkips } from '@/lib/services/reminders';

describe('business days', () => {
  it('Easter and movable holidays of 2026 and 2027', () => {
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');

    const h26 = holidaysOf(2026);
    for (const d of ['2026-02-16', '2026-02-17', '2026-04-03', '2026-06-04'])
      expect(h26.has(d), d).toBe(true);
    const h27 = holidaysOf(2027);
    for (const d of ['2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27'])
      expect(h27.has(d), d).toBe(true);
  });

  it('fixed holidays, Curitiba (8/Sep) and calendar extras', () => {
    expect(isBusinessDay('2026-09-08')).toBe(false); // Tuesday, Curitiba
    expect(isBusinessDay('2026-09-07')).toBe(false); // Monday, Independence
    expect(isBusinessDay('2026-11-20')).toBe(false); // Friday, Black Consciousness Day
    expect(isBusinessDay('2026-12-24')).toBe(true);

    const cal = { extraHolidays: [{ date: '2026-12-24', name: 'Recesso' }] };

    expect(isBusinessDay('2026-12-24', cal)).toBe(false);
    expect(isBusinessDay('2027-12-24', cal)).toBe(true); // an extra from another year does not count
  });

  it('skips weekends and holidays; zero and negatives', () => {
    expect(addBusinessDays('2026-11-13', 2)).toBe('2026-11-17'); // Fri + 2 (15/11 is a Sunday)
    expect(addBusinessDays('2026-11-16', 5)).toBe('2026-11-24'); // 20/11 pulado
    expect(addBusinessDays('2026-04-02', 1)).toBe('2026-04-06'); // quinta + 1 pula Sexta Santa
    expect(addBusinessDays('2026-02-13', 1)).toBe('2026-02-18'); // Carnaval
    expect(addBusinessDays('2026-11-16', 0)).toBe('2026-11-16');
    expect(addBusinessDays('2026-11-23', -1)).toBe('2026-11-19'); // goes back skipping 20/11
    expect(addBusinessDays('2026-05-29', 1)).toBe('2026-06-01');
    expect(addBusinessDays('2027-05-26', 1)).toBe('2027-05-28'); // Corpus Christi 2027
  });

  it('business days between dates', () => {
    expect(businessDaysBetween('2026-11-16', '2026-11-24')).toBe(5);
  });

  it('date and time in São Paulo', () => {
    expect(spDateTime('2026-11-19', '09:30').toISOString()).toBe('2026-11-19T12:30:00.000Z');
    expect(spYmd(new Date('2026-11-19T02:00:00Z'))).toBe('2026-11-18');
  });
});

const calendar = { extraHolidays: [] };
const rule = (over: Partial<RuleRow>): RuleRow => ({
  id: 1,
  trigger: 'interaction_logged',
  stageId: null,
  interactionOutcome: null,
  interactionDirection: null,
  interactionType: null,
  cadence: [
    { offsetBusinessDays: 2, time: '10:00', title: 'F1' },
    { offsetBusinessDays: 5, time: '10:00', title: 'F2' },
    { offsetBusinessDays: 10, time: '10:00', title: 'F3' },
  ],
  cancelOn: { inboundInteraction: true, stageLeft: true },
  ...over,
});
const proposal = rule({ id: 2, interactionType: 'proposal' });
const firstContact = rule({ id: 1, interactionDirection: 'outbound' });
const at = new Date('2026-11-16T15:00:00Z'); // segunda
const logged = (over: object = {}) =>
  ({
    kind: 'interaction_logged',
    anchor: 'i1',
    dealId: 'd1',
    type: 'proposal',
    direction: 'outbound',
    outcome: null,
    at,
    leadStatus: 'negotiating',
    ...over,
  }) as const;

describe('rules engine (planning)', () => {
  it('a proposal creates 3 reminders on the right business days, with a holiday in the middle', () => {
    const plan = planFollowups({
      event: logged(),
      rules: [firstContact, proposal],
      open: [],
      existingKeys: new Set(),
      calendar,
    });

    expect(plan.create.map((c) => c.dueAt.toISOString())).toEqual([
      '2026-11-18T13:00:00.000Z',
      '2026-11-24T13:00:00.000Z', // 20/11 (feriado) pulado
      '2026-12-01T13:00:00.000Z',
    ]);
    expect(plan.create.map((c) => c.dedupeKey)).toEqual([
      'rule:2:step:0:anchor:i1',
      'rule:2:step:1:anchor:i1',
      'rule:2:step:2:anchor:i1',
    ]);
  });

  describe('backdated interaction', () => {
    const now = new Date('2026-11-25T15:00:00Z'); // after steps 1 and 2, before step 3
    const plan = (over: object = {}, existingKeys = new Set<string>()) =>
      planFollowups({
        event: logged({ backdated: true, now, ...over }),
        rules: [firstContact, proposal],
        open: [],
        existingKeys,
        calendar,
      });

    it('keeps only the last past step, due now, and the future steps unchanged', () => {
      expect(plan().create.map((c) => [c.stepIndex, c.dueAt.toISOString()])).toEqual([
        [1, now.toISOString()],
        [2, '2026-12-01T13:00:00.000Z'],
      ]);
    });

    it('never creates an overdue reminder, even when every step is in the past', () => {
      const late = new Date('2026-12-20T15:00:00Z');
      const p = plan({ now: late });

      expect(p.create.map((c) => [c.stepIndex, c.dueAt.toISOString()])).toEqual([
        [2, late.toISOString()],
      ]);
    });

    it('replay does not bring the dropped steps back', () => {
      const keys = new Set(['rule:2:step:1:anchor:i1', 'rule:2:step:2:anchor:i1']);

      expect(plan({}, keys).create).toEqual([]);
      // only the last past step missing: it is recreated, the dropped step 0 is not
      expect(plan({}, new Set(['rule:2:step:2:anchor:i1'])).create.map((c) => c.stepIndex)).toEqual(
        [1],
      );
    });

    it('without the flag (ordinary interaction, even replayed late) nothing changes', () => {
      const p = planFollowups({
        event: logged({ now }),
        rules: [firstContact, proposal],
        open: [],
        existingKeys: new Set(),
        calendar,
      });

      expect(p.create.map((c) => c.dueAt.toISOString())).toEqual([
        '2026-11-18T13:00:00.000Z',
        '2026-11-24T13:00:00.000Z',
        '2026-12-01T13:00:00.000Z',
      ]);
    });

    it('a backdated interaction with only future steps changes nothing', () => {
      const p = plan({ now: new Date('2026-11-16T16:00:00Z') });

      expect(p.create.map((c) => c.dueAt.toISOString())).toEqual([
        '2026-11-18T13:00:00.000Z',
        '2026-11-24T13:00:00.000Z',
        '2026-12-01T13:00:00.000Z',
      ]);
    });
  });

  it('no response only applies with a lead in Approached, contact type and neutral outcome', () => {
    const plan = (over: object): number =>
      planFollowups({
        event: logged({ type: 'whatsapp', leadStatus: 'contacted', ...over }),
        rules: [firstContact],
        open: [],
        existingKeys: new Set(),
      }).create.length;

    expect(plan({})).toBe(3);
    expect(plan({ outcome: 'no_answer' })).toBe(3);
    expect(plan({ leadStatus: 'replied' })).toBe(0);
    expect(plan({ outcome: 'interested' })).toBe(0);
    expect(plan({ type: 'note' })).toBe(0);
    expect(plan({ direction: 'inbound' })).toBe(0);
  });

  it('skipFirstContact drops only the first-contact rule; proposal and inbound rules still apply', () => {
    const plan = (
      over: object,
      skipFirstContact: boolean,
      open: Array<{ dealId: null | string; id: string; ruleId: null | number }> = [],
    ) =>
      planFollowups({
        event: logged({ type: 'whatsapp', leadStatus: 'contacted', ...over }),
        rules: [
          firstContact,
          proposal,
          rule({
            id: 4,
            interactionOutcome: 'asked_later',
            cadence: [{ offsetBusinessDays: 20, time: '09:30', title: 'Retomar' }],
          }),
        ],
        open,
        existingKeys: new Set(),
        skipFirstContact,
      });

    expect(plan({}, false).create).toHaveLength(3);
    expect(plan({}, true).create).toHaveLength(0);
    expect(plan({ type: 'proposal' }, true).create.map((c) => c.dedupeKey)).toEqual([
      'rule:2:step:0:anchor:i1',
      'rule:2:step:1:anchor:i1',
      'rule:2:step:2:anchor:i1',
    ]);

    const later = plan({ direction: 'inbound', outcome: 'asked_later' }, true, [
      { id: 'a', ruleId: 1, dealId: 'd1' },
    ]);

    expect(later.cancel).toEqual(['a']);
    expect(later.create.map((c) => c.dedupeKey)).toEqual(['rule:4:step:0:anchor:i1']);
  });

  it('inbound cancels the open ones of rules with cancel_on; stage left only on the same deal', () => {
    const open = [
      { id: 'a', ruleId: 1, dealId: 'd1' },
      { id: 'b', ruleId: 3, dealId: 'd1' }, // rule without cancel_on
    ];
    const rules = [firstContact, rule({ id: 3, trigger: 'deal_created', cancelOn: {} })];
    const inbound = planFollowups({
      event: logged({ type: 'whatsapp', direction: 'inbound' }),
      rules,
      open,
      existingKeys: new Set(),
    });

    expect(inbound.cancel).toEqual(['a']);

    const moved = (dealId: string): string[] =>
      planFollowups({
        event: { kind: 'deal_stage_entered', anchor: 'h1', dealId, stageId: 3, at },
        rules,
        open,
        existingKeys: new Set(),
      }).cancel;

    expect(moved('d1')).toEqual(['a']);
    expect(moved('d2')).toEqual([]);
  });

  it('an interaction with an open reminder creates nothing; with none open it creates the whole cadence', () => {
    type Open = Array<{ dealId: null | string; id: string; ruleId: null | number }>;

    const run = (open: Open, replay?: boolean) =>
      planFollowups({
        event: logged(),
        rules: [firstContact, proposal],
        open,
        existingKeys: new Set(),
        calendar,
        replay,
      });
    const blockers: Open = [
      { id: 'm', ruleId: null, dealId: null }, // manual
      { id: 'mcp', ruleId: null, dealId: null }, // MCP
      { id: 'p', ruleId: 2, dealId: 'd1' }, // same rule
      { id: 'f', ruleId: 1, dealId: 'd1' }, // outra regra
      { id: 's', ruleId: null, dealId: 'd1' }, // stalled deal
    ];

    for (const o of blockers) expect(run([o]), o.id).toEqual({ create: [], cancel: [] });

    expect(run([]).create).toHaveLength(3);
    expect(run([blockers[0]!], true)).toEqual({ create: [], cancel: [] });
    expect(run([], true).create).toHaveLength(3);
  });

  it('inbound cancels by cancel_on and then creates if nothing is left open', () => {
    const later = rule({
      id: 5,
      interactionOutcome: 'asked_later',
      cadence: [{ offsetBusinessDays: 20, time: '09:30', title: 'Retomar' }],
      cancelOn: { inboundInteraction: true },
    });
    const run = (open: Array<{ dealId: null | string; id: string; ruleId: null | number }>) =>
      planFollowups({
        event: logged({ type: 'whatsapp', direction: 'inbound', outcome: 'asked_later' }),
        rules: [firstContact, later],
        open,
        existingKeys: new Set(),
        calendar,
      });
    const only = run([{ id: 'a', ruleId: 1, dealId: 'd1' }]);

    expect(only.cancel).toEqual(['a']);
    expect(only.create).toHaveLength(1);

    const withManual = run([
      { id: 'a', ruleId: 1, dealId: 'd1' },
      { id: 'm', ruleId: null, dealId: null },
    ]);

    expect(withManual.cancel).toEqual(['a']);
    expect(withManual.create).toHaveLength(0);
  });

  it('deal events do not change: open ones do not block and the same rule is replaced', () => {
    const stage = rule({ id: 6, trigger: 'deal_stage_entered', cancelOn: {} });
    const plan = planFollowups({
      event: { kind: 'deal_stage_entered', anchor: 'h2', dealId: 'd1', stageId: 3, at },
      rules: [stage],
      open: [
        { id: 'm', ruleId: null, dealId: null },
        { id: 'same', ruleId: 6, dealId: 'd1' },
      ],
      existingKeys: new Set(),
      calendar,
    });

    expect(plan.create).toHaveLength(3);
    expect(plan.cancel).toEqual(['same']);
  });

  it('dedupe: existing keys do not recreate; an open reminder blocks, with or without replay', () => {
    const base = { event: logged(), rules: [proposal], calendar };
    const keys = new Set(['rule:2:step:0:anchor:i1', 'rule:2:step:1:anchor:i1']);
    const p = planFollowups({ ...base, open: [], existingKeys: keys });

    expect(p.create.map((c) => c.stepIndex)).toEqual([2]);

    const open = [{ id: 'x', ruleId: 2, dealId: 'd1' }];

    expect(planFollowups({ ...base, open, existingKeys: keys })).toEqual({
      create: [],
      cancel: [],
    });
    expect(planFollowups({ ...base, open, existingKeys: keys, replay: true })).toEqual({
      create: [],
      cancel: [],
    });

    const all = new Set([...keys, 'rule:2:step:2:anchor:i1']);

    expect(planFollowups({ ...base, open, existingKeys: all }).cancel).toEqual([]);
  });

  it('a scheduled meeting uses the given date minus 1 business day; resume accepts an editable offset', () => {
    const meeting = rule({
      id: 4,
      interactionOutcome: 'meeting_set',
      cadence: [{ offsetBusinessDays: -1, time: '09:00', title: 'Preparar diagnóstico' }],
      cancelOn: {},
    });
    const p = planFollowups({
      event: logged({ type: 'call', outcome: 'meeting_set', meetingOn: '2026-11-23' }),
      rules: [meeting],
      open: [],
      existingKeys: new Set(),
    });

    expect(p.create[0]!.dueAt.toISOString()).toBe('2026-11-19T12:00:00.000Z'); // 20/11 pulado

    const later = rule({
      id: 5,
      interactionOutcome: 'asked_later',
      cadence: [{ offsetBusinessDays: 20, time: '09:30', title: 'Retomar' }],
    });
    const r = planFollowups({
      event: logged({
        type: 'whatsapp',
        direction: 'inbound',
        outcome: 'asked_later',
        resumeInDays: 3,
      }),
      rules: [later],
      open: [],
      existingKeys: new Set(),
    });

    expect(r.create[0]!.dueAt.toISOString()).toBe('2026-11-19T12:30:00.000Z');
  });

  it('stage triggers respect stage_id', () => {
    const won = rule({
      id: 6,
      trigger: 'deal_stage_entered',
      stageId: 7,
      cadence: [{ offsetBusinessDays: 1, time: '09:30', title: 'Onboarding' }],
      cancelOn: {},
    });
    const ev = (stageId: number) =>
      ({ kind: 'deal_stage_entered', anchor: 'h2', dealId: 'd1', stageId, at }) as const;
    const run = (stageId: number): PlannedReminder[] =>
      planFollowups({ event: ev(stageId), rules: [won], open: [], existingKeys: new Set() }).create;

    expect(run(7)).toHaveLength(1);
    expect(run(4)).toHaveLength(0);
  });
});

describe('message templates', () => {
  it('greeting by the São Paulo hour', () => {
    expect(greeting(new Date('2026-11-19T12:00:00Z'))).toBe('Bom dia'); // 09h
    expect(greeting(new Date('2026-11-19T15:00:00Z'))).toBe('Boa tarde'); // 12h
    expect(greeting(new Date('2026-11-19T21:00:00Z'))).toBe('Boa noite'); // 18h
    expect(greeting(new Date('2026-11-19T02:00:00Z'))).toBe('Boa noite');
  });

  it('replaces variables, warns about missing ones and blocks with {{', () => {
    const now = new Date('2026-11-19T12:00:00Z');
    const ok = renderTemplate('{{saudacao}}, {{ nome_negocio }}!', { nome_negocio: 'Café' }, now);

    expect(ok).toEqual({ text: 'Bom dia, Café!', missing: [], blocked: false });

    const bad = renderTemplate(
      'Oi {{nome_negocio}} {{bairro}} {{xyz}}',
      { nome_negocio: 'Café', bairro: ' ' },
      now,
    );

    expect(bad.missing).toEqual(['bairro', 'xyz']);
    expect(bad.blocked).toBe(true);
    expect(bad.text).toBe('Oi Café {{bairro}} {{xyz}}');
  });
});

describe('cifra AES-256-GCM', () => {
  const keys = { v1: 'a'.repeat(32), v2: 'b'.repeat(32) };

  it('round trip with a version prefix', () => {
    const blob = encrypt('refresh-token', keys);

    expect(blob.startsWith('v1.')).toBe(true);
    expect(blob).not.toContain('refresh-token');
    expect(decrypt(blob, keys)).toBe('refresh-token');
    expect(encrypt('x', keys) === encrypt('x', keys)).toBe(false); // random IV
  });
  it('rotation: reads the old version and encrypts with the new one', () => {
    const old = encrypt('tok', keys, 'v1');

    expect(encrypt('tok', keys, 'v2').startsWith('v2.')).toBe(true);
    expect(decrypt(old, keys)).toBe('tok');
  });
  it('rejects tampering, a wrong key and an invalid format', () => {
    const blob = encrypt('tok', keys);
    const parts = blob.split('.');

    parts[3] = Buffer.from('zzzz').toString('base64url');
    expect(() => decrypt(parts.join('.'), keys)).toThrow();
    expect(() => decrypt(blob, { v1: 'c'.repeat(32) })).toThrow();
    expect(() => decrypt('lixo', keys)).toThrow();
  });
});

describe('postpone, backoff and Calendar event', () => {
  const now = new Date('2026-11-19T20:00:00Z'); // Thursday, 17:00 in São Paulo

  it('postpone presets', () => {
    expect(snoozeDue('1h', now).toISOString()).toBe('2026-11-19T21:00:00.000Z');
    expect(snoozeDue('tomorrow', now).toISOString()).toBe('2026-11-20T12:30:00.000Z');
    // Thursday + 2 business days: Friday 20/11 is a holiday, so Tuesday 24/11
    expect(snoozeDue('plus2bd', now).toISOString()).toBe('2026-11-24T12:30:00.000Z');
  });

  it('backoff of 1, 5 and 30 min; after that only the job', () => {
    expect([1, 2, 3, 4, 9].map(backoffMinutes)).toEqual([1, 5, 30, null, null]);
  });

  it('event: title, description, time, reminders and private properties', () => {
    const e = buildEvent(
      {
        id: 'r1',
        leadId: 'l1',
        title: 'Ligar',
        notes: 'Falar do site',
        dueAt: new Date('2026-11-24T13:00:00Z'),
        durationMin: 15,
      },
      { name: 'Clínica X', phoneE164: '+5541999990000', nextAction: 'Enviar proposta' },
      { appUrl: 'https://crm.example.com', popupMinutes: [10, 0] },
    );

    expect(e.summary).toBe('Follow-up: Clínica X – Ligar');
    expect(e.description.split('\n')).toEqual([
      'Próxima ação: Enviar proposta',
      'Telefone: +5541999990000',
      'WhatsApp: https://wa.me/5541999990000',
      'Lead: https://crm.example.com/leads/l1',
      'Notas: Falar do site',
    ]);
    expect(e.start).toEqual({
      dateTime: '2026-11-24T13:00:00.000Z',
      timeZone: 'America/Sao_Paulo',
    });
    expect(e.end.dateTime).toBe('2026-11-24T13:15:00.000Z');
    expect(e.reminders).toEqual({
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 10 },
        { method: 'popup', minutes: 0 },
      ],
    });
    expect(e.extendedProperties.private).toEqual({ crmReminderId: 'r1', crmLeadId: 'l1' });
  });

  it('detecta invalid_grant', () => {
    expect(isInvalidGrant(new Error('invalid_grant'))).toBe(true);
    expect(isInvalidGrant({ message: 'x', response: { data: { error: 'invalid_grant' } } })).toBe(
      true,
    );
    expect(isInvalidGrant(new Error('timeout'))).toBe(false);
  });
});

describe('completionSkips (#120)', () => {
  it('a cadence step skips its own rule; a ready message skips the first-contact rule', () => {
    expect(completionSkips({ dedupeKey: null, messageChannel: null })).toEqual({
      skipRuleIds: [],
      skipFirstContact: false,
    });
    expect(completionSkips({ dedupeKey: 'rule:7:step:2:anchor:i1', messageChannel: null })).toEqual(
      {
        skipRuleIds: [7],
        skipFirstContact: false,
      },
    );

    for (const channel of ['whatsapp', 'email', 'other'])
      expect(completionSkips({ dedupeKey: null, messageChannel: channel })).toEqual({
        skipRuleIds: [],
        skipFirstContact: true,
      });
  });
});
