import moment from 'moment-hijri';
import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { addCalendarDays, BookingCalendarView, calendarDate, calendarRange, calendarTimeMinutes, stepCalendar } from './calendar-dates';

export interface CalendarBooking {
  id: string;
  title?: string;
  description?: string;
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
  @Input() kind: 'bookings' | 'reminders' = 'bookings';
  readonly system = signal<'gregorian' | 'islamic-umalqura'>('islamic-umalqura');
  @Input() loading = false;
  @Input() failed = false;
  @Output() rangeChange = new EventEmitter<{ from: string; to: string }>();
  @Output() bookingSelected = new EventEmitter<CalendarBooking>();
  @Output() addBooking = new EventEmitter<string>();
  @Output() retry = new EventEmitter<void>();
  readonly range = computed(() => this.dateRange(this.anchor(),this.view()));
  readonly cells = computed(() => {
    const range = this.dateRange(this.anchor(),'month');
    const first = addCalendarDays(range.from,-calendarDate(range.from).getUTCDay());
    const length = Math.ceil((calendarDate(range.to).getTime()-calendarDate(first).getTime())/86400000/7)*7;
    return Array.from({length},(_,i) => { const key = addCalendarDays(first,i); return { key, inMonth: key >= range.from && key < range.to }; });
  });
  private dateRange(anchor:string,view:BookingCalendarView) {
    if (this.system() === 'gregorian' || view === 'day' || view === 'week') return calendarRange(anchor,view);
    const start = moment.utc(anchor).locale('en').iDate(1);
    if (view === 'year') start.iMonth(0);
    const end = start.clone().add(view === 'year' ? 12 : 1,'iMonth');
    return {from:start.format('YYYY-MM-DD'),to:end.format('YYYY-MM-DD')};
  }
  setSystem(system:'gregorian' | 'islamic-umalqura') { this.system.set(system); this.publishRange(); }
  readonly statuses = computed(() => this.kind === 'reminders' ? ['SENT','PENDING','FAILED'] : ['COMPLETED','PENDING','CANCELLED']);
  statusLabel(status:string) { return this.kind === 'reminders' ? 'reminder_status_' + status.toLowerCase() : status; }
  statusCount(status:string) { const range=this.range(); return this.records().filter(record=>record.status===status && record.date.slice(0,10)>=range.from && record.date.slice(0,10)<range.to).length; }
  recordTitle(record:CalendarBooking) { return record.title || (this.language() === 'ar' ? record.service?.name_ar : record.service?.name_en) || record.customer?.fullName || '—'; }

  readonly days = computed(() => {
    const range = this.range();
    return Array.from({ length: this.view() === 'week' ? 7 : 1 }, (_, index) => addCalendarDays(range.from, index));
  });
  readonly months = computed(() => {
    const start = this.dateRange(this.anchor(),'year').from;
    return Array.from({length:12},(_,month)=>this.system()==='gregorian' ? `${this.anchor().slice(0,4)}-${String(month+1).padStart(2,'0')}-01` : moment.utc(start).locale('en').add(month,'iMonth').format('YYYY-MM-DD'));
  });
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
  step(direction: number) { this.anchor.set(this.system() === 'gregorian' || this.view() === 'day' || this.view() === 'week' ? stepCalendar(this.anchor(), this.view(), direction) : moment.utc(this.anchor()).locale('en').iDate(1).add(direction * (this.view() === 'year' ? 12 : 1),'iMonth').format('YYYY-MM-DD')); this.selectedDay.set(this.anchor()); this.publishRange(); }
  today() { this.anchor.set(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' })); this.selectedDay.set(this.anchor()); this.publishRange(); }
  selectDay(key:string) { this.selectedDay.set(key); if (window.matchMedia('(max-width:767px)').matches) { this.anchor.set(key); this.view.set('day'); this.publishRange(); } }
  openMonth(key: string) { this.anchor.set(key); this.selectedDay.set(key); this.view.set('month'); this.publishRange(); }
  private publishRange() { this.rangeChange.emit(this.range()); }
  label(key: string, weekday = false) {
    return calendarDate(key).toLocaleDateString(this.language(), { calendar: this.system() === 'gregorian' ? 'gregory' : this.system(), numberingSystem: 'latn', year: 'numeric', month: 'long', ...(weekday ? { day: 'numeric', weekday: 'long' } : {}), timeZone: 'UTC' });
  }
  readonly weekDays = computed(() => {
    const start=calendarRange(this.anchor(),'week').from;
    return Array.from({length:7},(_,i)=>addCalendarDays(start,i));
  });
  readonly timelineDays = computed(() => this.view()==='week' ? this.weekDays() : [this.anchor()]);
  readonly timelineHours = computed(() => {
    const times=this.timelineDays().flatMap(day=>this.events(day).map(record=>calendarTimeMinutes(record.startTime))).filter(Number.isFinite);
    const first=Math.min(8,...times.map(time=>Math.floor(time/60)));
    const last=Math.max(16,...times.map(time=>Math.floor(time/60)));
    return Array.from({length:last-first+1},(_,i)=>first+i);
  });
  hourEvents(day:string,hour:number) { return this.events(day).filter(record=>Math.floor(calendarTimeMinutes(record.startTime)/60)===hour); }
  untimedEvents(day:string) { return this.events(day).filter(record=>!Number.isFinite(calendarTimeMinutes(record.startTime))); }
  hourLabel(hour:number) { return `${String(hour).padStart(2,'0')}:00`; }
  weekdayLabel(day:string) { return calendarDate(day).toLocaleDateString(this.language(),{weekday:'short',timeZone:'UTC'}); }
  pickWeekDay(day:string) { this.anchor.set(day); this.selectedDay.set(day); this.publishRange(); }
  mobilePeriodLabel() {
    if(this.view()==='day') return calendarDate(this.anchor()).toLocaleDateString(this.language(),{calendar:this.system()==='gregorian'?'gregory':this.system(),numberingSystem:'latn',weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
    if(this.view()==='week') return `${this.dayNumber(this.weekDays()[0])} – ${this.dayNumber(this.weekDays()[6])} ${this.monthLabel()}`;
    return this.monthLabel();
  }
  monthLabel() { return calendarDate(this.anchor()).toLocaleDateString(this.language(),{calendar:this.system()==='gregorian'?'gregory':this.system(),month:'long',timeZone:'UTC'}); }
  compactTime(record:CalendarBooking) { const minutes=calendarTimeMinutes(record.startTime); if (!Number.isFinite(minutes)) return ''; const hour=Math.floor(minutes/60)%12 || 12; return minutes%60 ? `${hour}:${String(minutes%60).padStart(2,'0')}` : String(hour); }
  yearLabel() { return calendarDate(this.anchor()).toLocaleDateString(this.language(),{calendar:this.system()==='gregorian'?'gregory':this.system(),numberingSystem:'latn',year:'numeric',timeZone:'UTC'}); }
  dayNumber(key: string) { return this.system() === 'gregorian' ? String(Number(key.slice(-2))) : calendarDate(key).toLocaleDateString(this.language(),{calendar:this.system(),numberingSystem:'latn',day:'numeric',timeZone:'UTC'}); }
  events(key: string) { return this.byDay().get(key) ?? []; }
  monthCount(key: string) { const range=this.dateRange(key,'month'); return this.records().filter(booking=>booking.date.slice(0,10)>=range.from && booking.date.slice(0,10)<range.to).length; }
}
