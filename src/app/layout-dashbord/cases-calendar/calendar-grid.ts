import { Injectable } from '@angular/core';
import moment from 'moment-hijri';
import { CalendarView, HIJRI_MONTH_NAMES_AR, WEEKDAY_NAMES_AR } from './hijri-calendar';

/** Which calendar the grids are laid out in. Sessions are always matched by their Hijri date. */
export type CalendarSystem = 'hijri' | 'gregorian';

/** One day in a month, week or year grid. */
export interface DayCell {
  /** Gregorian "YYYY-MM-DD" — the day's identity, whatever the system. */
  iso: string;
  /** Canonical Hijri "iYYYY-iMM-iDD", the key sessions are bucketed by. */
  hijri: string;
  /** Day of the month in the active system. */
  day: number;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  inMonth: boolean;
  isToday: boolean;
}

/** A month laid out in whole Sunday-first weeks. */
export interface MonthGrid {
  /** Gregorian date of the month's first day. */
  iso: string;
  name: string;
  year: number;
  weeks: DayCell[][];
}

const GREGORIAN_MONTH_NAMES_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

type Moment = ReturnType<typeof moment>;

const pad = (n: number) => String(n).padStart(2, '0');
// Built from the numeric getters: format() follows the active locale's digits.
const isoOf = (m: Moment) => `${m.year()}-${pad(m.month() + 1)}-${pad(m.date())}`;
const hijriOf = (m: Moment) => `${m.iYear()}-${pad(m.iMonth() + 1)}-${pad(m.iDate())}`;
const parse = (iso: string) => moment(iso, 'YYYY-MM-DD');

/** A stored Hijri date ("1448-6-7" or "1448-06-07") as canonical "iYYYY-iMM-iDD"; null if malformed. */
export function canonicalHijri(value: string | null | undefined): string | null {
  const m = value?.trim().match(/^(\d{3,4})-(\d{1,2})-(\d{1,2})$/);
  return m ? `${m[1]}-${pad(+m[2])}-${pad(+m[3])}` : null;
}

/**
 * Lays out day, week, month and year grids in either the Hijri (Umm al-Qura) or
 * Gregorian calendar. Every cell carries both dates, so sessions stored by Hijri
 * date land on the right cell in either system.
 */
@Injectable({ providedIn: 'root' })
export class CalendarGrid {
  today(): string {
    return isoOf(moment());
  }

  /** Today as a canonical Hijri date, the format the calendar's `day` query param expects. */
  todayHijri(): string {
    return hijriOf(moment());
  }

  /** The Gregorian day for a canonical Hijri date, or null when it isn't one. */
  fromHijri(hijri: string): string | null {
    const m = moment(hijri, 'iYYYY-iMM-iDD');
    return /^\d{4}-\d{2}-\d{2}$/.test(hijri) && m.isValid() ? isoOf(m) : null;
  }

  /** Moves the anchor by whole units of the view, keeping the day where it can. */
  step(system: CalendarSystem, view: CalendarView, iso: string, delta: number): string {
    const m = parse(iso);
    if (view === 'day') return isoOf(m.add(delta, 'days'));
    if (view === 'week') return isoOf(m.add(delta * 7, 'days'));
    const unit = view === 'year' ? this.yearUnit(system) : this.monthUnit(system);
    return isoOf(m.add(delta, unit));
  }

  /**
   * Hijri `[from, to)` to fetch for a view. Day and week views also fetch the
   * whole month around them, which the side month calendar marks up.
   */
  range(system: CalendarSystem, view: CalendarView, iso: string): { from: string; to: string } {
    const m = parse(iso);
    if (view === 'year') {
      const start = m.clone().startOf(this.yearUnit(system));
      return { from: hijriOf(start), to: hijriOf(start.add(1, this.yearUnit(system))) };
    }
    const monthStart = m.clone().startOf(this.monthUnit(system));
    const monthEnd = monthStart.clone().add(1, this.monthUnit(system));
    const weekStart = m.clone().subtract(m.day(), 'days');
    const weekEnd = weekStart.clone().add(7, 'days');
    return {
      from: hijriOf(moment.min(monthStart, weekStart)),
      to: hijriOf(moment.max(monthEnd, weekEnd)),
    };
  }

  /** The month containing the date, in as many whole weeks as it spans. */
  month(system: CalendarSystem, iso: string): MonthGrid {
    const first = parse(iso).startOf(this.monthUnit(system));
    const next = first.clone().add(1, this.monthUnit(system));
    const cursor = first.clone().subtract(first.day(), 'days');
    const today = this.today();
    const weeks: DayCell[][] = [];
    while (cursor.isBefore(next)) {
      const week: DayCell[] = [];
      for (let i = 0; i < 7; i++, cursor.add(1, 'days')) {
        week.push(this.cell(system, cursor, today, !cursor.isBefore(first) && cursor.isBefore(next)));
      }
      weeks.push(week);
    }
    return { iso: isoOf(first), name: this.monthName(system, first), year: this.yearOf(system, first), weeks };
  }

  /** Sunday to Saturday of the week containing the date. */
  week(system: CalendarSystem, iso: string): DayCell[] {
    const m = parse(iso);
    const cursor = m.subtract(m.day(), 'days');
    const today = this.today();
    return Array.from({ length: 7 }, (_, i) => this.cell(system, cursor.clone().add(i, 'days'), today, true));
  }

  /** The twelve months of the year containing the date. */
  year(system: CalendarSystem, iso: string): MonthGrid[] {
    const start = parse(iso).startOf(this.yearUnit(system));
    return Array.from({ length: 12 }, (_, i) =>
      this.month(system, isoOf(start.clone().add(i, this.monthUnit(system)))),
    );
  }

  /** Toolbar label: "نوفمبر 2026", "15 – 21 نوفمبر 2026", "17 نوفمبر 2026" or "2026". */
  periodLabel(system: CalendarSystem, view: CalendarView, iso: string): string {
    const m = parse(iso);
    if (view === 'year') return String(this.yearOf(system, m));
    if (view === 'month') return `${this.monthName(system, m)} ${this.yearOf(system, m)}`;
    if (view === 'day') return this.dateLabel(system, m);
    const start = m.clone().subtract(m.day(), 'days');
    const end = start.clone().add(6, 'days');
    const sameMonth = this.monthName(system, start) === this.monthName(system, end);
    const from = sameMonth ? this.dayOf(system, start) : this.dateLabel(system, start, false);
    return `${from} – ${this.dateLabel(system, end)}`;
  }

  /** "الثلاثاء، 17 نوفمبر 2026"; without the year when `withYear` is false. */
  dayLabel(system: CalendarSystem, iso: string, withYear = true): string {
    const m = parse(iso);
    return `${WEEKDAY_NAMES_AR[m.day()]}، ${this.dateLabel(system, m, withYear)}`;
  }

  monthLabel(system: CalendarSystem, iso: string): string {
    return this.monthName(system, parse(iso));
  }

  private cell(system: CalendarSystem, m: Moment, today: string, inMonth: boolean): DayCell {
    const iso = isoOf(m);
    return { iso, hijri: hijriOf(m), day: this.dayOf(system, m), weekday: m.day(), inMonth, isToday: iso === today };
  }

  private dateLabel(system: CalendarSystem, m: Moment, withYear = true): string {
    const date = `${this.dayOf(system, m)} ${this.monthName(system, m)}`;
    return withYear ? `${date} ${this.yearOf(system, m)}` : date;
  }

  private dayOf(system: CalendarSystem, m: Moment): number {
    return system === 'hijri' ? m.iDate() : m.date();
  }

  private yearOf(system: CalendarSystem, m: Moment): number {
    return system === 'hijri' ? m.iYear() : m.year();
  }

  private monthName(system: CalendarSystem, m: Moment): string {
    return system === 'hijri' ? HIJRI_MONTH_NAMES_AR[m.iMonth()] : GREGORIAN_MONTH_NAMES_AR[m.month()];
  }

  private monthUnit(system: CalendarSystem) {
    return (system === 'hijri' ? 'iMonth' : 'month') as moment.unitOfTime.StartOf & moment.unitOfTime.DurationConstructor;
  }

  private yearUnit(system: CalendarSystem) {
    return (system === 'hijri' ? 'iYear' : 'year') as moment.unitOfTime.StartOf & moment.unitOfTime.DurationConstructor;
  }
}

/** Places a pop-up beside its trigger, kept inside the viewport. */
export function popupPosition(trigger: DOMRect, width: number, height: number): { top: number; left: number } {
  const left = trigger.left - width - 8 >= 8 ? trigger.left - width - 8 : Math.min(trigger.right + 8, innerWidth - width - 8);
  const top = Math.max(8, Math.min(trigger.top - 40, innerHeight - height - 8));
  return { top, left };
}
