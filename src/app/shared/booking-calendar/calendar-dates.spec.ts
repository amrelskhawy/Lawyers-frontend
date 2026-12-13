import { addCalendarDays, calendarRange, calendarTimeMinutes, monthCells, stepCalendar } from './calendar-dates';

describe('booking calendar dates', () => {
  it('orders mixed Arabic, English and 24-hour booking times chronologically', () => {
    const times = ['02:00 PM', '9:30 ص', '12:00 AM', '23:15', '12:00 م'];
    expect(times.sort((a, b) => calendarTimeMinutes(a) - calendarTimeMinutes(b))).toEqual(['12:00 AM', '9:30 ص', '12:00 م', '02:00 PM', '23:15']);
  });
  it('places missing or invalid booking times after valid times', () => {
    for (const value of [null, undefined, '', '25:00', '12:99', '0:00 AM']) expect(calendarTimeMinutes(value)).toBe(Number.POSITIVE_INFINITY);
  });
  it('builds complete leap-month grids without duplicating dates', () => {
    const cells = monthCells('2028-02-20');
    const days = cells.filter((value): value is string => value !== null);
    expect(cells.length % 7).toBe(0);
    expect(days.length).toBe(29);
    expect(new Set(days).size).toBe(29);
    expect(days[28]).toBe('2028-02-29');
  });
  it('uses exclusive ranges across year boundaries', () => {
    expect(calendarRange('2026-12-31', 'week')).toEqual({ from: '2026-12-27', to: '2027-01-03' });
    expect(calendarRange('2026-12-31', 'year')).toEqual({ from: '2026-01-01', to: '2027-01-01' });
    expect(calendarRange('2026-12-31', 'day')).toEqual({ from: '2026-12-31', to: '2027-01-01' });
  });
  it('steps from month-end without skipping a month', () => {
    expect(stepCalendar('2026-01-31', 'month', 1)).toBe('2026-02-01');
    expect(addCalendarDays('2028-02-28', 1)).toBe('2028-02-29');
  });
});
