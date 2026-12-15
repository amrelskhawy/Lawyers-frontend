import { CalendarGrid, canonicalHijri } from './calendar-grid';

describe('CalendarGrid', () => {
  let grid: CalendarGrid;

  beforeEach(() => {
    grid = new CalendarGrid();
  });

  describe('month', () => {
    it('lays out a Gregorian month in whole Sunday-first weeks', () => {
      const m = grid.month('gregorian', '2026-11-17');
      expect(m.name).toBe('نوفمبر');
      expect(m.year).toBe(2026);
      expect(m.weeks.length).toBe(5); // 1 Nov 2026 is a Sunday; 30 days fill 5 weeks
      expect(m.weeks.every((w) => w.length === 7)).toBeTrue();
      expect(m.weeks[0][0]).toEqual(jasmine.objectContaining({ iso: '2026-11-01', day: 1, weekday: 0, inMonth: true }));
      expect(m.weeks[4][6]).toEqual(jasmine.objectContaining({ iso: '2026-12-05', inMonth: false }));
    });

    it('lays out a Hijri month with Hijri day numbers', () => {
      const m = grid.month('hijri', '2026-12-23');
      const inMonth = m.weeks.flat().filter((c) => c.inMonth);
      expect(m.name).toBe('رجب');
      expect(m.year).toBe(1448);
      expect(inMonth[0].day).toBe(1);
      expect(inMonth.every((c) => c.hijri.startsWith('1448-07-'))).toBeTrue();
    });

    it('keys every cell by its Hijri date', () => {
      const cell = grid.month('gregorian', '2026-12-23').weeks.flat().find((c) => c.iso === '2026-12-23')!;
      expect(cell.hijri).toBe('1448-07-14');
    });
  });

  describe('week', () => {
    it('runs Sunday to Saturday around the date', () => {
      const week = grid.week('gregorian', '2026-11-17');
      expect(week.map((c) => c.iso)).toEqual([
        '2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21',
      ]);
    });
  });

  describe('range', () => {
    it('covers the whole month for the month view', () => {
      const { from, to } = grid.range('gregorian', 'month', '2026-11-17');
      expect([grid.fromHijri(from), grid.fromHijri(to)]).toEqual(['2026-11-01', '2026-12-01']);
    });

    it('stretches the day view to the month and week around it', () => {
      // Week of 29 Nov runs into December, past the end of the month.
      const { to } = grid.range('gregorian', 'day', '2026-11-30');
      expect(grid.fromHijri(to)).toBe('2026-12-06');
    });

    it('covers the whole Hijri year for the Hijri year view', () => {
      expect(grid.range('hijri', 'year', '2026-12-23')).toEqual({ from: '1448-01-01', to: '1449-01-01' });
    });
  });

  describe('step', () => {
    it('moves by the unit of the view', () => {
      expect(grid.step('gregorian', 'day', '2026-12-31', 1)).toBe('2027-01-01');
      expect(grid.step('gregorian', 'week', '2026-11-17', -1)).toBe('2026-11-10');
      expect(grid.step('gregorian', 'month', '2026-01-31', 1)).toBe('2026-02-28');
      expect(grid.step('gregorian', 'year', '2026-11-17', 1)).toBe('2027-11-17');
    });

    it('moves by Hijri months in the Hijri calendar', () => {
      expect(grid.step('hijri', 'month', '2026-12-23', 1)).toBe(grid.fromHijri('1448-08-14')!);
    });
  });

  describe('labels', () => {
    it('names the period of each view', () => {
      expect(grid.periodLabel('gregorian', 'month', '2026-11-17')).toBe('نوفمبر 2026');
      expect(grid.periodLabel('gregorian', 'week', '2026-11-17')).toBe('15 – 21 نوفمبر 2026');
      expect(grid.periodLabel('gregorian', 'week', '2026-11-30')).toBe('29 نوفمبر – 5 ديسمبر 2026');
      expect(grid.periodLabel('gregorian', 'year', '2026-11-17')).toBe('2026');
    });

    it('names a day with its weekday', () => {
      expect(grid.dayLabel('gregorian', '2026-11-17')).toBe('الثلاثاء، 17 نوفمبر 2026');
      expect(grid.dayLabel('gregorian', '2026-11-17', false)).toBe('الثلاثاء، 17 نوفمبر');
    });
  });

  describe('Hijri conversion', () => {
    it('reads canonical Hijri dates back to Gregorian', () => {
      expect(grid.fromHijri('1448-07-14')).toBe('2026-12-23');
      expect(grid.fromHijri('not-a-date')).toBeNull();
    });

    it('pads loose stored Hijri dates', () => {
      expect(canonicalHijri('1448-7-4')).toBe('1448-07-04');
      expect(canonicalHijri(' 1448-07-14 ')).toBe('1448-07-14');
      expect(canonicalHijri('')).toBeNull();
      expect(canonicalHijri(null)).toBeNull();
    });
  });
});
