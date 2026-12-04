import { describe, expect, it } from 'vitest';

import { spDateTime } from '@/lib/followups/business-days';
import { shiftDueAt, snoozeShiftBase } from '@/lib/followups/deal-snooze-shift';

const at = (ymd: string, hhmm: string): Date => spDateTime(ymd, hhmm);

describe('shiftDueAt', () => {
  it('keeps the business-day offset across a holiday and a weekend', () => {
    // 2027-03-26 is Good Friday
    expect(shiftDueAt(at('2027-03-12', '09:30'), '2027-03-10', '2027-03-25')).toEqual(
      at('2027-03-30', '09:30'),
    );
  });

  it('moves an overdue reminder to the resume date at its time of day', () => {
    expect(shiftDueAt(at('2027-03-08', '16:00'), '2027-03-10', '2027-03-25')).toEqual(
      at('2027-03-25', '16:00'),
    );
  });

  it('moves a same-day reminder to the resume date', () => {
    expect(shiftDueAt(at('2027-03-10', '08:00'), '2027-03-10', '2027-03-25')).toEqual(
      at('2027-03-25', '08:00'),
    );
  });

  it('skips the weekend with offset 1 from a Friday resume date', () => {
    expect(shiftDueAt(at('2027-03-11', '10:00'), '2027-03-10', '2027-04-02')).toEqual(
      at('2027-04-05', '10:00'),
    );
  });

  it('lands offset 0 on a non-business resume date and offset 1 on the next business day', () => {
    expect(shiftDueAt(at('2027-03-10', '10:00'), '2027-03-10', '2027-03-27')).toEqual(
      at('2027-03-27', '10:00'),
    );
    expect(shiftDueAt(at('2027-03-11', '10:00'), '2027-03-10', '2027-03-27')).toEqual(
      at('2027-03-29', '10:00'),
    );
  });

  it('skips extra holidays', () => {
    const cal = { extraHolidays: [{ date: '2027-03-30', name: 'Extra' }] };

    expect(shiftDueAt(at('2027-03-12', '09:30'), '2027-03-10', '2027-03-25', cal)).toEqual(
      at('2027-03-31', '09:30'),
    );
  });

  it('keeps the order of several reminders', () => {
    const dues = ['2027-03-08', '2027-03-10', '2027-03-11', '2027-03-12', '2027-03-19'].map((d) =>
      at(d, '09:00'),
    );
    const moved = dues.map((d) => shiftDueAt(d, '2027-03-10', '2027-03-25').getTime());

    expect(moved).toEqual([...moved].sort((a, b) => a - b));
  });

  it('keeps the São Paulo time of day even when it is the next day in UTC', () => {
    const out = shiftDueAt(at('2027-03-12', '23:30'), '2027-03-10', '2027-03-25');

    expect(out).toEqual(at('2027-03-30', '23:30'));
    expect(out.toISOString()).toBe('2027-03-31T02:30:00.000Z');
  });

  it('keeps seconds and milliseconds, so an unchanged date returns the same instant', () => {
    const due = new Date(at('2027-03-25', '12:30').getTime() + 45_123);

    expect(shiftDueAt(due, '2027-03-25', '2027-03-25')).toEqual(due);
    expect(shiftDueAt(at('2027-03-12', '09:30'), '2027-03-10', '2027-03-25')).toEqual(
      at('2027-03-30', '09:30'),
    );
    expect(
      shiftDueAt(new Date(at('2027-03-12', '09:30').getTime() + 7_500), '2027-03-10', '2027-03-25'),
    ).toEqual(new Date(at('2027-03-30', '09:30').getTime() + 7_500));
  });
});

describe('snoozeShiftBase', () => {
  it('uses today when not postponed', () => {
    expect(snoozeShiftBase(null, '2027-03-10')).toBe('2027-03-10');
  });

  it('uses the previous resume date while it is still in the future', () => {
    expect(snoozeShiftBase('2027-03-25', '2027-03-10')).toBe('2027-03-25');
  });

  it('uses today when the previous date is today or past', () => {
    expect(snoozeShiftBase('2027-03-10', '2027-03-10')).toBe('2027-03-10');
    expect(snoozeShiftBase('2027-03-01', '2027-03-10')).toBe('2027-03-10');
  });
});
