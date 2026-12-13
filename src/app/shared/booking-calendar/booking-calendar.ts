import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { addCalendarDays, BookingCalendarView, calendarDate, calendarRange, calendarTimeMinutes, monthCells, stepCalendar } from './calendar-dates';

export interface CalendarBooking {
  id: string;
  date: string;
  startTime: string | null;
  status: string;
  customer?: { fullName: string };
  service?: { name_ar: string; name_en: string };
}

@Component({
  selector: 'app-booking-calendar',
  standalone: false,
  templateUrl: './booking-calendar.html',
  styleUrl: './booking-calendar.scss',
})
export class BookingCalendar implements OnInit {
  private readonly translate = inject(TranslateService);
  readonly language = toSignal(this.translate.onLangChange.pipe(map(event => event.lang === 'en' ? 'en' as const : 'ar' as const)), { initialValue: this.translate.currentLang === 'en' ? 'en' as const : 'ar' as const });
  readonly views: BookingCalendarView[] = ['day', 'week', 'month', 'year'];
  readonly view = signal<BookingCalendarView>('month');
  readonly anchor = signal(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' }));
  readonly selectedDay = signal(this.anchor());
  private readonly records = signal<CalendarBooking[]>([]);
  @Input() set bookings(value: CalendarBooking[]) { this.records.set(value); }
  @Input() loading = false;
  @Input() failed = false;
  @Output() rangeChange = new EventEmitter<{ from: string; to: string }>();
  @Output() bookingSelected = new EventEmitter<CalendarBooking>();
  @Output() addBooking = new EventEmitter<string>();
  @Output() retry = new EventEmitter<void>();
  readonly range = computed(() => calendarRange(this.anchor(), this.view()));
  readonly cells = computed(() => monthCells(this.anchor()));
  readonly days = computed(() => {
    const range = this.range();
    return Array.from({ length: this.view() === 'week' ? 7 : 1 }, (_, index) => addCalendarDays(range.from, index));
  });
  readonly months = computed(() => Array.from({ length: 12 }, (_, month) => `${this.anchor().slice(0, 4)}-${String(month + 1).padStart(2, '0')}-01`));
  readonly byDay = computed(() => {
    const result = new Map<string, CalendarBooking[]>();
    for (const booking of this.records()) {
      const key = booking.date.slice(0, 10);
      result.set(key, [...(result.get(key) ?? []), booking]);
    }
    for (const bookings of result.values()) bookings.sort((a, b) => calendarTimeMinutes(a.startTime) - calendarTimeMinutes(b.startTime) || a.id.localeCompare(b.id));
    return result;
  });
  readonly weekdayKeys = ['SUn', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  ngOnInit() { this.publishRange(); }
  setView(view: BookingCalendarView) { if (view !== this.view()) { this.view.set(view); this.publishRange(); } }
  step(direction: number) { this.anchor.set(stepCalendar(this.anchor(), this.view(), direction)); this.selectedDay.set(this.anchor()); this.publishRange(); }
  today() { this.anchor.set(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' })); this.selectedDay.set(this.anchor()); this.publishRange(); }
  openMonth(key: string) { this.anchor.set(key); this.selectedDay.set(key); this.view.set('month'); this.publishRange(); }
  private publishRange() { this.rangeChange.emit(this.range()); }
  label(key: string, weekday = false) {
    return calendarDate(key).toLocaleDateString(this.language(), { year: 'numeric', month: 'long', ...(weekday ? { day: 'numeric', weekday: 'long' } : {}), timeZone: 'UTC' });
  }
  dayNumber(key: string) { return Number(key.slice(-2)).toLocaleString(this.language()); }
  events(key: string) { return this.byDay().get(key) ?? []; }
  monthCount(key: string) { return this.records().filter(booking => booking.date.startsWith(key.slice(0, 7))).length; }
}
