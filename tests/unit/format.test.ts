import { describe, expect, it } from 'vitest';

import { currentYear } from '@/lib/format';
import { createFormat } from '@/lib/i18n/format';

const pt = createFormat('pt-BR');
const en = createFormat('en');
const plain = (s: string): string => s.replaceAll(/[\u00A0\u202F]/g, ' ');

describe('dates', () => {
  const at = new Date('2026-12-19T17:30:00Z'); // 14:30 in São Paulo

  it('keeps one decimal place in ratings', () => {
    expect(createFormat('pt-BR').rating('4.50')).toBe('4,5');
    expect(createFormat('en').rating('4.50')).toBe('4.5');
    expect(createFormat('en').rating(5)).toBe('5.0');
  });

  it('date and time follow the language', () => {
    expect(pt.dateTime(at)).toBe('19/12/2026, 14:30');
    expect(en.dateTime(at)).toBe('12/19/2026, 2:30 PM');
    expect(pt.date(at)).toBe('19/12/2026');
    expect(en.date(at)).toBe('12/19/2026');
    expect(pt.time(at)).toBe('14:30');
    expect(en.time(at)).toBe('2:30 PM');
    expect(pt.dateTimeShort(at)).toBe('19/12 14:30');
    expect(en.dateTimeShort(at)).toBe('12/19 2:30 PM');
  });

  it('never emits the narrow no-break space (Node and browsers disagree about it)', () => {
    for (const s of [en.dateTime(at), en.time(at), en.dateTimeShort(at)])
      expect(s).not.toContain('\u202F');
  });

  it('uses the São Paulo day around UTC midnight', () => {
    expect(pt.dateTime(new Date('2026-12-20T02:59:00Z'))).toBe('19/12/2026, 23:59');
    expect(en.dateTime(new Date('2026-12-20T03:00:00Z'))).toBe('12/20/2026, 12:00 AM');
    expect(pt.dateTime(new Date('2026-12-20T03:00:00Z'))).toBe('20/12/2026, 00:00');
  });

  it('formats calendar days without time zone drift', () => {
    expect(pt.day('2026-01-01')).toBe('01/01/2026');
    expect(en.day('2026-01-01')).toBe('01/01/2026');
    expect(pt.day('2026-12-03')).toBe('03/12/2026');
    expect(en.day('2026-12-03')).toBe('12/03/2026');
    expect(pt.dayMonth('2026-12-03')).toBe('03/12');
    expect(en.dayMonth('2026-12-03')).toBe('12/03');
  });

  it('resumeDate omits the year only when it is the current one', () => {
    expect(pt.resumeDate('2027-02-15', '2026-12-03')).toBe('15/02/2027');
    expect(pt.resumeDate('2026-12-20', '2026-12-03')).toBe('20/12');
    expect(en.resumeDate('2027-02-15', '2026-12-03')).toBe('02/15/2027');
    expect(en.resumeDate('2026-12-20', '2026-12-03')).toBe('12/20');
    expect(pt.resumeDate('2027-01-01', '2026-12-31')).toBe('01/01/2027');
  });
});

describe('numbers', () => {
  it('money is always BRL, written in the language of the UI', () => {
    expect(plain(pt.money('1500'))).toBe('R$ 1.500,00');
    expect(plain(en.money(1500))).toBe('R$1,500.00');
  });

  it('null and empty money become a dash', () => {
    for (const f of [pt, en]) for (const v of [null, undefined, '']) expect(f.money(v)).toBe('—');
  });

  it('percent rounds, and a zero denominator becomes a dash', () => {
    expect(pt.percent(0.6667)).toBe('67%');
    expect(en.percent(0.6667)).toBe('67%');
    expect(pt.percent(null)).toBe('—');
  });

  it('number takes the separators of the language and the Intl options', () => {
    expect(pt.number(12345.6)).toBe('12.345,6');
    expect(en.number(12345.6)).toBe('12,345.6');
    expect(pt.number(4, { minimumFractionDigits: 1 })).toBe('4,0');
    expect(en.number(4, { minimumFractionDigits: 1 })).toBe('4.0');
  });
});

describe('calendar days in words', () => {
  it('writes the weekday and the long date in the language of the UI', () => {
    expect(pt.weekday('2026-11-19')).toBe('qui., 19/11/2026');
    expect(en.weekday('2026-11-19')).toBe('Thu, 11/19/2026');
    expect(pt.dayLong('2026-11-21')).toBe('21 de novembro de 2026');
    expect(en.dayLong('2026-11-21')).toBe('November 21, 2026');
  });
});

describe('relative', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const at = (minutes: number): Date => new Date(now.getTime() + minutes * 60_000);

  it('picks the largest unit that fits, in the language of the UI', () => {
    expect(pt.relative(at(-5), now)).toBe('há 5 minutos');
    expect(en.relative(at(-5), now)).toBe('5 minutes ago');
    expect(pt.relative(at(180), now)).toBe('em 3 horas');
    expect(en.relative(at(180), now)).toBe('in 3 hours');
    expect(pt.relative(at(-60 * 24), now)).toBe('ontem');
    expect(en.relative(at(-60 * 24), now)).toBe('yesterday');
  });
});

describe('currentYear', () => {
  it('uses the America/Sao_Paulo time zone at the turn of the year', () => {
    expect(currentYear(new Date('2027-01-01T02:00:00Z'))).toBe(2026); // 31/12 23:00 in Brasília
    expect(currentYear(new Date('2027-01-01T03:00:00Z'))).toBe(2027);
  });
});
