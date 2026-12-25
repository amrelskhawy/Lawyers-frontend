import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ILawyerOption } from '../../core/Models/case.model';
import { IConsultantReminder, ReminderStatus } from '../../core/Models/reminder.model';
import { Data } from '../../core/Servies/data';
import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { CalendarGrid, CalendarSystem, DayCell, MonthGrid, popupPosition } from '../cases-calendar/calendar-grid';
import { CalendarView, WEEKDAY_NAMES_AR } from '../cases-calendar/hijri-calendar';

interface ReminderStatusView {
  label: string;
  tone: string;
  color: string;
}

/** Figma 696:13675 labels: تم الإرسال · فشل الإرسال · مجدول, plus ملغى for cancelled reminders. */
const STATUS_VIEW: Record<ReminderStatus, ReminderStatusView> = {
  SENT: { label: 'تم الإرسال', tone: 'done', color: '#1f6b45' },
  FAILED: { label: 'فشل الإرسال', tone: 'failed', color: '#c0392b' },
  PENDING: { label: 'مجدول', tone: 'pending', color: '#925c13' },
  CANCELLED: { label: 'ملغى', tone: 'cancelled', color: '#6b7280' },
};

/** A memo-request reminder, shaped for the calendar's chips, cards and pop-up. */
interface CalendarReminder {
  id: string;
  caseId: string;
  statusKey: ReminderStatus;
  channel: NonNullable<IConsultantReminder['channel']>;
  /** Gregorian day "YYYY-MM-DD" the memo is due. */
  day: string;
  clientName: string;
  consultantId: string;
  consultantName: string;
  caseNumber: string;
  courtName: string;
  memoType: string;
  deadlineLabel: string;
  status: ReminderStatusView;
}

const STATUS_OPTIONS: { value: '' | ReminderStatus; label: string }[] = [
  { value: '', label: 'كل الحالات' },
  { value: 'SENT', label: 'تم الإرسال' },
  { value: 'FAILED', label: 'فشل الإرسال' },
  { value: 'PENDING', label: 'مجدول' },
  { value: 'CANCELLED', label: 'ملغى' },
];
const CHIPS_PER_DAY = 2;
const POPUP_WIDTH = 320;
const POPUP_HEIGHT = 300;

/** Consultant memo reminders on the shared calendar layout — Figma 696:13675 / 702:28124. */
@Component({
  selector: 'app-consultant-reminders',
  standalone: false,
  templateUrl: './consultant-reminders.html',
  styleUrl: './consultant-reminders.scss',
})
export class ConsultantReminders implements OnInit {
  private readonly data = inject(Data);
  private readonly grid = inject(CalendarGrid);
  private readonly router = inject(Router);

  readonly weekdays = WEEKDAY_NAMES_AR;
  readonly weekdayInitials = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
  readonly chipsPerDay = CHIPS_PER_DAY;
  readonly statusOptions = STATUS_OPTIONS;
  readonly legend = [STATUS_VIEW.SENT, STATUS_VIEW.FAILED];
  readonly views: { value: CalendarView; label: string }[] = [
    { value: 'day', label: 'يوم' },
    { value: 'week', label: 'أسبوع' },
    { value: 'month', label: 'شهر' },
    { value: 'year', label: 'سنة' },
  ];
  readonly systems: { value: CalendarSystem; label: string }[] = [
    { value: 'gregorian', label: 'ميلادي' },
    { value: 'hijri', label: 'هجري' },
  ];

  readonly system = signal<CalendarSystem>('gregorian');
  readonly view = signal<CalendarView>('month');
  readonly anchor = signal(this.grid.today());

  readonly search = signal('');
  readonly consultantId = signal('');
  readonly status = signal<'' | ReminderStatus>('');
  readonly channel = signal<'' | 'WHATSAPP'>('');
  readonly consultants = signal<ILawyerOption[]>([]);
  readonly loading = signal(false);
  private readonly reminders = signal<CalendarReminder[]>([]);

  readonly opened = signal<CalendarReminder | null>(null);
  readonly openedAt = signal({ top: 0, left: 0 });

  /** Consultants only see their own memo requests, so the filter is for managers. */
  readonly canFilterByConsultant = ['ADMIN', 'MODERATOR'].includes(JSON.parse(sessionStorage.getItem('user') ?? 'null')?.role);

  ngOnInit(): void {
    this.load();
    if (this.canFilterByConsultant) {
      this.data.get<{ data: ILawyerOption[] }>('cases/lawyers').subscribe((res) =>
        this.consultants.set((res?.data ?? []).filter((u) => u.role === 'CONSULTANT')),
      );
    }
  }

  private load(): void {
    this.loading.set(true);
    this.data.get<{ data: IConsultantReminder[] }>('reminders/consultant').subscribe({
      next: (res) => {
        this.reminders.set((res?.data ?? []).flatMap((r) => this.toCalendarReminder(r) ?? []));
        this.loading.set(false);
      },
      error: () => {
        this.reminders.set([]);
        this.loading.set(false);
      },
    });
  }

  private toCalendarReminder(r: IConsultantReminder): CalendarReminder | null {
    const deadline = r.memoDeadline ?? r.case?.memoDeadline;
    if (!deadline) return null;
    const status = STATUS_VIEW[r.status];
    return {
      id: r.id,
      caseId: r.caseId,
      statusKey: r.status,
      // WhatsApp is the only channel reminders go out on today.
      channel: r.channel ?? 'WHATSAPP',
      day: deadline.slice(0, 10),
      clientName: r.case?.customer?.fullName ?? '—',
      consultantId: r.case?.consultantId ?? '',
      consultantName: r.case?.consultant?.nameAr ?? r.case?.consultant?.name ?? '—',
      caseNumber: r.case?.caseNumber ?? r.case?.customer?.agencyNumber ?? '',
      courtName: r.case?.courtName ?? '',
      memoType: r.case?.memoType ?? '—',
      deadlineLabel: this.grid.dayLabel('gregorian', deadline.slice(0, 10)),
      status,
    };
  }

  // ── Filtering and bucketing ──────────────────────────────────────────────
  private readonly visible = computed(() => {
    const q = this.search().trim().toLowerCase();
    const consultant = this.consultantId();
    const status = this.status();
    const channel = this.channel();
    return this.reminders().filter(
      (r) =>
        (!q || r.clientName.toLowerCase().includes(q) || r.caseNumber.toLowerCase().includes(q) || r.consultantName.toLowerCase().includes(q)) &&
        (!consultant || r.consultantId === consultant) &&
        (!status || r.statusKey === status) &&
        (!channel || r.channel === channel),
    );
  });

  private readonly byDay = computed(() => {
    const buckets = new Map<string, CalendarReminder[]>();
    for (const r of this.visible()) buckets.set(r.day, [...(buckets.get(r.day) ?? []), r]);
    return buckets;
  });

  remindersOn(cell: DayCell): CalendarReminder[] {
    return this.byDay().get(cell.iso) ?? [];
  }

  /** Distinct status colors of a day's reminders, for the year view's dots. */
  statusDots(cell: DayCell): string[] {
    return [...new Set(this.remindersOn(cell).map((r) => r.status.color))].slice(0, 3);
  }

  monthCount(month: MonthGrid): number {
    return month.weeks.flat().filter((c) => c.inMonth).reduce((n, c) => n + this.remindersOn(c).length, 0);
  }

  // ── Grids ────────────────────────────────────────────────────────────────
  readonly month = computed(() => this.grid.month(this.system(), this.anchor()));
  readonly week = computed(() => this.grid.week(this.system(), this.anchor()));
  readonly year = computed(() => this.grid.year(this.system(), this.anchor()));
  readonly selectedDay = computed(() => this.week().find((c) => c.iso === this.anchor())!);
  readonly selectedReminders = computed(() => this.remindersOn(this.selectedDay()));
  readonly periodLabel = computed(() => this.grid.periodLabel(this.system(), this.view(), this.anchor()));
  readonly selectedLabel = computed(() => this.grid.dayLabel(this.system(), this.anchor(), false));
  readonly selectedFullLabel = computed(() => this.grid.dayLabel(this.system(), this.anchor()));
  readonly metrics = computed(() => {
    const all = this.reminders();
    return [
      { label: 'إجمالي التذكيرات', value: all.length },
      { label: 'تم الإرسال', value: all.filter((r) => r.statusKey === 'SENT').length },
      { label: 'فشل الإرسال', value: all.filter((r) => r.statusKey === 'FAILED').length },
    ];
  });

  outsideMonthName(cell: DayCell): string {
    return this.grid.monthLabel(this.system(), cell.iso);
  }

  // ── Navigation ───────────────────────────────────────────────────────────
  setView(view: CalendarView): void {
    this.view.set(view);
  }

  setSystem(system: CalendarSystem): void {
    this.system.set(system);
  }

  move(delta: number): void {
    this.anchor.set(this.grid.step(this.system(), this.view(), this.anchor(), delta));
  }

  /** Clears the sheet's filters; the search box keeps its text. */
  resetFilters(): void {
    this.consultantId.set('');
    this.status.set('');
    this.channel.set('');
  }

  selectDay(cell: DayCell): void {
    this.anchor.set(cell.iso);
  }

  openMonth(month: MonthGrid): void {
    this.anchor.set(month.iso);
    this.view.set('month');
  }

  // ── Pop-up ───────────────────────────────────────────────────────────────
  openReminder(reminder: CalendarReminder, event: MouseEvent): void {
    event.stopPropagation();
    const trigger = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.openedAt.set(popupPosition(trigger, POPUP_WIDTH, POPUP_HEIGHT));
    this.opened.set(reminder);
  }

  @HostListener('document:click')
  @HostListener('document:keydown.escape')
  @HostListener('window:resize')
  @HostListener('window:scroll')
  closeReminder(): void {
    this.opened.set(null);
  }

  viewCase(reminder: CalendarReminder): void {
    navigateDashboard(this.router, ['/dashboard/content/client-cases', reminder.caseId]);
  }
}
