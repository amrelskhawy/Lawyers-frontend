import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Content } from '../content/content';
import { CalendarBooking } from '../../shared/booking-calendar/booking-calendar';
import { Data } from '../../core/Servies/data';

@Component({
  selector: 'app-reservations',
  standalone: false,
  templateUrl: './reservations.html',
  styleUrl: './reservations.scss',
})
export class Reservations implements OnInit {
  readonly preview = inject(Content).preview;
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private range: { from: string; to: string } | null = null;
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly search = signal('');
  readonly calendarBookings = computed<CalendarBooking[]>(() => {
    const query = this.search().trim().toLowerCase();
    return this.filteredBookings().filter(booking => !query || [booking.customer?.fullName, booking.customer?.phone, booking.service?.name_ar, booking.service?.name_en]
      .some(value => value?.toLowerCase().includes(query)));
  });
  ngOnInit() {
    this.generateCalendar();
    if (!this.preview) this.getAllBooking();
  }

  constructor(private Data: Data) { }

  displayDate: Date = new Date();
  daysInMonth: number[] = [];
  emptyCells: any[] = [];
  visibelDilogBooking: boolean = false;
  visibleBooksPopup: boolean = false;
  visibleManualBooking: boolean = false;
  selectedBookingDate = signal<string | null>(null);
  selectedDayBooks = signal<any[]>([]);
  selectedDay = signal<number>(0);
  bookings = signal<any[]>([]);
  obj = signal<any[]>([]);
  selectedStatus = signal<string>('All');
  filteredBookings = signal<any[]>([]);
  months = [
    { name: 'يناير', value: 0 },
    { name: 'فبراير', value: 1 },
    { name: 'مارس', value: 2 },
    { name: 'أبريل', value: 3 },
    { name: 'مايو', value: 4 },
    { name: 'يونيو', value: 5 },
    { name: 'يوليو', value: 6 },
    { name: 'أغسطس', value: 7 },
    { name: 'سبتمبر', value: 8 },
    { name: 'أكتوبر', value: 9 },
    { name: 'نوفمبر', value: 10 },
    { name: 'ديسمبر', value: 11 },
  ];

  selectedMonth: any = this.months[new Date().getMonth()];

  onMonthChange(event: any) {
    const selectedMonthValue = event.value.value;
    const currentYear = this.displayDate.getFullYear();
    this.displayDate = new Date(currentYear, selectedMonthValue, 1);
    this.generateCalendar();
  }

  getAllBooking() {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.failed.set(false);
    this.request = this.Data.get('bookings', this.preview && this.range ? this.range : undefined).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res: any) => {
        this.bookings.set(res.data);
        this.GetAllBookingByStatus(this.selectedStatus());
        this.loading.set(false);
      },
      error: () => { this.failed.set(true); this.loading.set(false); },
    });
  }

  loadRange(range: { from: string; to: string }) { this.range = range; this.getAllBooking(); }
  createOnDate(date: string) { this.selectedBookingDate.set(date); this.visibleManualBooking = true; }

  GetAllBookingByStatus(status: string) {
    this.selectedStatus.set(status);

    if (status === 'All') {
      this.filteredBookings.set(this.bookings());
    } else {
      const filtered = this.bookings().filter((b) => b.status === status);
      this.filteredBookings.set(filtered);
    }
  }

  generateCalendar() {
    const year = this.displayDate.getFullYear();
    const month = this.displayDate.getMonth();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const lastDay = new Date(year, month + 1, 0).getDate();
    this.emptyCells = Array(firstDayIndex).fill(null);
    this.daysInMonth = Array.from({ length: lastDay }, (_, i) => i + 1);
  }

  // getBookingsForDay(day: number) {
  //   const year = this.displayDate.getFullYear();
  //   const month = this.displayDate.getMonth();
  //   return this.bookings().filter((b) => {
  //     if (!b.date) return false;
  //     const bookingDate = new Date(b.date);
  //     return (
  //       bookingDate.getFullYear() === year &&
  //       bookingDate.getMonth() === month &&
  //       bookingDate.getDate() === day
  //     );
  //   });
  // }

  // changeMonth(offset: number) {
  //   this.displayDate = new Date(this.displayDate.setMonth(this.displayDate.getMonth() + offset));
  //   this.generateCalendar();
  // }

  getBookingsForDay(day: number) {
    const year = this.displayDate.getFullYear();
    const month = this.displayDate.getMonth();

    return this.filteredBookings().filter((b) => {
      if (!b.date) return false;

      const bookingDate = new Date(b.date);

      return (
        bookingDate.getFullYear() === year &&
        bookingDate.getMonth() === month &&
        bookingDate.getDate() === day
      );
    });
  }

  onShowDilogBooking(book: any) {
    this.visibelDilogBooking = true;
    this.obj.set(book);
  }
  getnameServies(book: any) {
    let lang = localStorage.getItem('Language');
    const name = book[`name_${lang}`];
    return name && name.length > 5 ? name.substring(0, 5) + '...' : name;
  }

  onchangeStatusBooking() {
    this.visibelDilogBooking = false;
    this.getAllBooking();
  }

  onOpenManualBooking() {
    this.selectedBookingDate.set(null);
    this.visibleManualBooking = true;
  }

  onDayClick(day: number) {
    const year = this.displayDate.getFullYear();
    const month = this.displayDate.getMonth();
    // Build YYYY-MM-DD with zero-padding
    const mm = String(month + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    this.selectedBookingDate.set(`${year}-${mm}-${dd}`);
    this.visibleManualBooking = true;
  }

  onManualBookingCreated() {
    this.getAllBooking();
  }

  onViewMore(day: number, books: any[]) {
    this.selectedDay.set(day);
    this.selectedDayBooks.set(books);
    this.visibleBooksPopup = true;
  }

  dayHours: string[] = Array.from({ length: 24 }, (_, i) => `${i < 10 ? '0' + i : i}:00`);

  getEventStyle(book: any) {
    const parseTime = (time: string) => {
      if (!time) return 0;
      const [hourStr, minuteStr] = time.split(':');
      return parseInt(hourStr, 10) + (parseInt(minuteStr, 10) / 60);
    };

    const start = parseTime(book.startTime) || 9;
    const end = parseTime(book.endTime) || (start + 1);

    // Each hour block is 60px high
    // Add a 2px offset to the top and subtract 4px from the total height to create a gap between abutting events
    const top = (start * 60) + 2;
    const height = Math.max((end - start) * 60 - 4, 30);

    return {
      top: `${top}px`,
      height: `${height}px`
    };
  }
}
