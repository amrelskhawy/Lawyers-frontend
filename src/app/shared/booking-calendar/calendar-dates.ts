export type BookingCalendarView = 'day' | 'week' | 'month' | 'year';

export function calendarDate(key: string): Date {
  return new Date(`${key}T12:00:00Z`);
}

export function calendarKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addCalendarDays(key: string, days: number): string {
  const date = calendarDate(key);
  date.setUTCDate(date.getUTCDate() + days);
  return calendarKey(date);
}

export function calendarRange(anchor: string, view: BookingCalendarView) {
  const date = calendarDate(anchor);
  if (view === 'day') return { from: anchor, to: addCalendarDays(anchor, 1) };
  if (view === 'week') {
    const from = addCalendarDays(anchor, -date.getUTCDay());
    return { from, to: addCalendarDays(from, 7) };
  }
  const year = date.getUTCFullYear();
  const month = view === 'year' ? 0 : date.getUTCMonth();
  return {
    from: calendarKey(new Date(Date.UTC(year, month, 1, 12))),
    to: calendarKey(new Date(Date.UTC(view === 'year' ? year + 1 : year, view === 'year' ? 0 : month + 1, 1, 12))),
  };
}

export function monthCells(anchor: string): (string | null)[] {
  const range = calendarRange(anchor, 'month');
  const padding = calendarDate(range.from).getUTCDay();
  const count = Math.round((calendarDate(range.to).getTime() - calendarDate(range.from).getTime()) / 86400000);
  const cells: (string | null)[] = Array.from({ length: padding }, () => null);
  for (let day = 0; day < count; day++) cells.push(addCalendarDays(range.from, day));
  while (cells.length % 7) cells.push(null);
  return cells;
}

export function stepCalendar(anchor: string, view: BookingCalendarView, direction: number): string {
  if (view === 'day' || view === 'week') return addCalendarDays(anchor, direction * (view === 'week' ? 7 : 1));
  const date = calendarDate(anchor);
  return calendarKey(new Date(Date.UTC(date.getUTCFullYear() + (view === 'year' ? direction : 0),
    date.getUTCMonth() + (view === 'month' ? direction : 0), 1, 12)));
}
/** Sort legacy 12-hour and current 24-hour booking times on the same scale. */
export function calendarTimeMinutes(value: string | null | undefined): number {
  const match = value?.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM|ص|م)?$/i);
  if (!match) return Number.POSITIVE_INFINITY;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3]?.toUpperCase();
  if (minute > 59 || hour > (period ? 12 : 23) || (period && hour < 1)) return Number.POSITIVE_INFINITY;
  if (period) hour = hour % 12 + (period === 'PM' || period === 'م' ? 12 : 0);
  return hour * 60 + minute;
}
