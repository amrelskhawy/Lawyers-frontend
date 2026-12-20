import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import {
  CASE_DEGREE_OPTIONS,
  IDataCase,
  ILawyerOption,
  caseStatus,
  caseTypeLabel,
} from '../../core/Models/case.model';
import { Data } from '../../core/Servies/data';
import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { format12h } from '../../core/utils/time-format';
import { CalendarGrid, CalendarSystem, DayCell, MonthGrid, canonicalHijri, popupPosition } from './calendar-grid';
import { CalendarView, WEEKDAY_NAMES_AR } from './hijri-calendar';

/** A case session, shaped for the calendar's chips, cards and details pop-up. */
interface CalendarSession {
  id: string;
  date: string;
  hijri: string;
  /** "HH:mm", 24h; '' when the session has no time. */
  time: string;
  hour: number | null;
  title: string;
  clientName: string;
  lawyerId: string;
  lawyerName: string;
  consultantId: string;
  consultantName: string;
  caseNumber: string;
  courtName: string;
  degree: { label: string; color: string };
  status: ReturnType<typeof caseStatus>;
  /** The session report for this session, if one exists. */
  reportId: string | null;
  /** sent: delivered to the send service · unsent: a draft exists or the session is today/past · pending: a future session without a report. */
  reportState: 'sent' | 'unsent' | 'pending';
}

const NEUTRAL_DEGREE = { label: 'غير محددة', color: '#6b7280' };
/** Sessions shown inside a month cell before the "+N جلسة أخرى" line. */
const CHIPS_PER_DAY = 2;
/** Office hours the week and day grids always show (Figma 519:12547). */
const FIRST_HOUR = 8;
const LAST_HOUR = 16;
const POPUP_WIDTH = 320;
const POPUP_HEIGHT = 376;

@Component({
  selector: 'app-cases-calendar',
  standalone: false,
  templateUrl: './cases-calendar.html',
  styleUrl: './cases-calendar.scss',
})
export class CasesCalendar implements OnInit {
  private readonly data = inject(Data);
  private readonly grid = inject(CalendarGrid);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly weekdays = WEEKDAY_NAMES_AR;
  readonly weekdayInitials = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
  readonly degrees = CASE_DEGREE_OPTIONS;
  readonly chipsPerDay = CHIPS_PER_DAY;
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
  readonly statusOptions = [
    { value: '', label: 'كل الحالات' },
    { value: 'active', label: 'قيد المتابعة' },
    { value: 'done', label: 'مكتملة' },
  ];

  readonly system = signal<CalendarSystem>('gregorian');
  readonly view = signal<CalendarView>('month');
  /** The selected day ("YYYY-MM-DD"); every view is centred on it. */
  readonly anchor = signal(this.grid.today());

  readonly search = signal('');
  readonly lawyerId = signal('');
  readonly consultantId = signal('');
  readonly status = signal('');
  /** Phone only: the filters open as a bottom sheet. */
  readonly filterSheetOpen = signal<boolean>(false);
  readonly staff = signal<ILawyerOption[]>([]);
  readonly lawyers = computed(() => this.staff().filter((u) => u.role !== 'CONSULTANT'));
  readonly consultants = computed(() => this.staff().filter((u) => u.role === 'CONSULTANT'));

  readonly loading = signal(false);
  readonly failed = signal(false);
  private readonly attempt = signal(0);
  private readonly sessions = signal<CalendarSession[]>([]);

  readonly opened = signal<CalendarSession | null>(null);

  /** Clears the sheet's filters; the search box keeps its text. */
  resetFilters(): void {
    this.lawyerId.set('');
    this.consultantId.set('');
    this.status.set('');
  }
  readonly openedAt = signal({ top: 0, left: 0 });
  readonly openedDate = computed(() => {
    const iso = this.grid.fromHijri(this.opened()?.hijri ?? '');
    return iso ? this.grid.dayLabel(this.system(), iso) : '';
  });

  readonly canFilterByStaff = ['ADMIN', 'MODERATOR'].includes(JSON.parse(sessionStorage.getItem('user') ?? 'null')?.role);

  constructor() {
    const request = computed(() => ({
      ...this.grid.range(this.system(), this.view(), this.anchor()),
      attempt: this.attempt(),
    }));
    toObservable(request)
      .pipe(
        distinctUntilChanged((a, b) => a.from === b.from && a.to === b.to && a.attempt === b.attempt),
        tap(() => this.loading.set(true)),
        switchMap(({ from, to }) =>
          this.data.get<{ data: IDataCase[] }>('cases', { from, to }).pipe(
            map((res) => ({ ok: true, cases: res?.data ?? [] })),
            catchError(() => of({ ok: false, cases: [] as IDataCase[] })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ ok, cases }) => {
        this.failed.set(!ok);
        this.sessions.set(cases.flatMap((c) => this.toSession(c) ?? []));
        this.loading.set(false);
      });
  }

  ngOnInit(): void {
    // Deep link to one day: ?day=iYYYY-iMM-iDD.
    // Deep link to a day (?day=iYYYY-iMM-iDD), optionally with a view (?view=week).
    const day = this.grid.fromHijri(this.route.snapshot.queryParamMap.get('day') ?? '');
    const requestedView = this.route.snapshot.queryParamMap.get('view') as CalendarView | null;
    if (day) this.anchor.set(day);
    if (requestedView && this.views.some(option => option.value === requestedView)) this.view.set(requestedView);
    else if (day) this.view.set('day');
    if (this.canFilterByStaff) {
      this.data.get<{ data: ILawyerOption[] }>('cases/lawyers').subscribe((res) => this.staff.set(res?.data ?? []));
    }
  }

  retry(): void {
    this.attempt.update((n) => n + 1);
  }

  // ── Filtering and bucketing ──────────────────────────────────────────────
  private readonly visible = computed(() => {
    const q = this.search().trim().toLowerCase();
    const lawyer = this.lawyerId();
    const consultant = this.consultantId();
    const status = this.status();
    return this.sessions().filter((s) =>
      (!q || s.clientName.toLowerCase().includes(q) || s.caseNumber.toLowerCase().includes(q)) &&
      (!lawyer || s.lawyerId === lawyer) &&
      (!consultant || s.consultantId === consultant) &&
      (!status || s.status.tone === status),
    );
  });

  private readonly byDay = computed(() => {
    const buckets = new Map<string, CalendarSession[]>();
    for (const s of this.visible()) buckets.set(s.hijri, [...(buckets.get(s.hijri) ?? []), s]);
    buckets.forEach((list) => list.sort((a, b) => a.time.localeCompare(b.time)));
    return buckets;
  });

  sessionsOn(cell: DayCell): CalendarSession[] {
    return this.byDay().get(cell.hijri) ?? [];
  }

  /** A cell's sessions in one hour slot; the null slot holds sessions with no time. */
  sessionsAt(cell: DayCell, hour: number | null): CalendarSession[] {
    return this.sessionsOn(cell).filter((s) => s.hour === hour);
  }

  /** Distinct degree colors of a day's sessions, for the year view's dots. */
  degreeDots(cell: DayCell): string[] {
    return [...new Set(this.sessionsOn(cell).map((s) => s.degree.color))].slice(0, 3);
  }

  monthCount(month: MonthGrid): number {
    return month.weeks.flat().filter((c) => c.inMonth).reduce((n, c) => n + this.sessionsOn(c).length, 0);
  }

  // ── Grids ────────────────────────────────────────────────────────────────
  readonly month = computed(() => this.grid.month(this.system(), this.anchor()));
  readonly week = computed(() => this.grid.week(this.system(), this.anchor()));
  readonly year = computed(() => this.grid.year(this.system(), this.anchor()));
  readonly selectedDay = computed(() => this.week().find((c) => c.iso === this.anchor())!);
  readonly selectedSessions = computed(() => this.sessionsOn(this.selectedDay()));
  readonly periodLabel = computed(() => this.grid.periodLabel(this.system(), this.view(), this.anchor()));
  readonly selectedLabel = computed(() => this.grid.dayLabel(this.system(), this.anchor(), false));
  readonly selectedFullLabel = computed(() => this.grid.dayLabel(this.system(), this.anchor()));

  /**
   * Hour rows of the week and day timelines: office hours, widened to fit any
   * session outside them, plus a leading null row when some session has no time.
   */
  readonly hours = computed<(number | null)[]>(() => {
    const cells = this.view() === 'day' ? [this.selectedDay()] : this.week();
    const booked = cells.flatMap((c) => this.sessionsOn(c)).map((s) => s.hour);
    const timed = booked.filter((h): h is number => h !== null);
    const first = Math.min(FIRST_HOUR, ...timed);
    const last = Math.max(LAST_HOUR, ...timed);
    const office = Array.from({ length: last - first + 1 }, (_, i) => first + i);
    return booked.includes(null) ? [null, ...office] : office;
  });

  outsideMonthName(cell: DayCell): string {
    return this.grid.monthLabel(this.system(), cell.iso);
  }

  hourLabel(hour: number | null): string {
    return hour === null ? 'بدون موعد' : `${String(hour).padStart(2, '0')}:00`;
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

  selectDay(cell: DayCell): void {
    this.anchor.set(cell.iso);
  }

  openMonth(month: MonthGrid): void {
    this.anchor.set(month.iso);
    this.view.set('month');
  }

  // ── Session details pop-up ───────────────────────────────────────────────
  openSession(session: CalendarSession, event: MouseEvent): void {
    event.stopPropagation();
    const trigger = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.openedAt.set(popupPosition(trigger, POPUP_WIDTH, POPUP_HEIGHT));
    this.opened.set(session);
  }

  @HostListener('document:click')
  @HostListener('document:keydown.escape')
  @HostListener('window:resize')
  @HostListener('window:scroll')
  closeSession(): void {
    this.opened.set(null);
  }

  timeLabel(session: CalendarSession): string {
    return session.time ? format12h(session.time, 'ar') : 'بدون موعد';
  }

  private toSession(c: IDataCase): CalendarSession | null {
    const hijri = canonicalHijri(c.sessionHijriDate);
    if (!hijri) return null;
    const degree = CASE_DEGREE_OPTIONS.find((o) => o.value === c.caseDegree) ?? NEUTRAL_DEGREE;
    const time = c.sessionTime ?? '';
    const report = this.reportFor(c);
    const date = riyadhDay(c.sessionDate) ?? this.grid.fromHijri(hijri) ?? '';
    const sessionDue = !!date && date <= riyadhDay(new Date().toISOString())!;
    const reportState: CalendarSession['reportState'] = report?.sentToClientAt
      ? 'sent'
      : report || sessionDue ? 'unsent' : 'pending';
    return {
      id: c.id,
      date,
      hijri,
      time,
      hour: time ? Number(time.slice(0, 2)) : null,
      title: caseTypeLabel(c),
      clientName: c.customer?.fullName ?? '—',
      lawyerId: c.preferredLawyerId ?? '',
      lawyerName: c.preferredLawyer?.name ?? c.preferredLawyerName ?? '—',
      consultantId: c.consultantId ?? '',
      consultantName: c.consultant?.name ?? c.consultantName ?? '—',
      caseNumber: c.caseNumber ?? '',
      courtName: c.courtName ?? '',
      degree: { label: degree.label, color: degree.color },
      status: caseStatus(c),
      reportId: report?.id ?? null,
      reportState,
    };
  }

  /** The session report for this case's session day; a sent report wins over a draft. */
  private reportFor(c: IDataCase): { id: string; sentToClientAt: string | null } | null {
    if (!c.sessionDate) return null;
    const day = riyadhDay(c.sessionDate);
    const sameDay = (c.sessionReports ?? []).filter(
      (r) => !!day && riyadhDay(r.sessionDate) === day,
    );
    return sameDay.find((r) => r.sentToClientAt) ?? sameDay[0] ?? null;
  }

  /** Opens the session's report, or starts one when none exists yet. */
  openReport(session: CalendarSession, event: Event): void {
    event.stopPropagation();
    const commands = session.reportId
      ? ['/dashboard/content/session-report', session.id, session.reportId]
      : ['/dashboard/content/session-report', session.id];
    navigateDashboard(this.router, commands, session.reportId ? undefined : {
      queryParams: { sessionDate: session.date, sessionTime: session.time, hijriDate: session.hijri },
    });
  }
}

function riyadhDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
}
