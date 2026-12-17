import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Content } from '../content/content';
import { CalendarBooking } from '../../shared/booking-calendar/booking-calendar';
import { Router } from '@angular/router';
import moment from 'moment-hijri';
import { Data } from '../../core/Servies/data';
import { IConsultantReminder } from '../../core/Models/reminder.model';
import { ILawyerOption } from '../../core/Models/case.model';
import {
  CalendarView,
  HijriCalendar,
  HijriDayCell,
  HijriParts,
  WEEKDAY_NAMES_AR,
} from '../cases-calendar/hijri-calendar';

/** A memo reminder decorated for display inside a calendar cell. */
interface CalendarMemo {
  reminder: IConsultantReminder;
  caseNumber: string;
  clientName: string;
  courtName: string;
  consultantName: string;
  memoType: string;
  deadlineFormatted: string;
  /** Hijri canonical key "iYYYY-iMM-iDD" derived from the Gregorian memoDeadline. */
  hijriKey: string;
  /** Chip background colour keyed on reminder status. */
  color: string;
}

interface YearMonth {
  iYear: number;
  iMonth: number;
  name: string;
  weeks: HijriDayCell[][];
  count: number;
}

const STATUS_COLORS: Record<string, string> = {
  SENT: '#0f766e',
  FAILED: '#dc2626',
  PENDING: '#d97706',
  CANCELLED: '#64748b',
};
const MAX_CHIPS = 3;

@Component({
  selector: 'app-consultant-reminders',
  standalone: false,
  templateUrl: './consultant-reminders.html',
  styleUrl: './consultant-reminders.scss',
})
export class ConsultantReminders implements OnInit {
  readonly preview = inject(Content).preview;
  readonly search = signal('');
  readonly status = signal('');
  readonly channel = signal('');
  readonly mobileFiltersVisible = signal(false);
  filterDraft = { consultant:'', status:'', channel:'' };
  openMobileFilters() { this.filterDraft={consultant:this.selectedConsultantId(),status:this.status(),channel:this.channel()}; this.mobileFiltersVisible.set(true); }
  applyMobileFilters() { this.selectedConsultantId.set(this.filterDraft.consultant); this.status.set(this.filterDraft.status); this.channel.set(this.filterDraft.channel); this.mobileFiltersVisible.set(false); }
  resetMobileFilters() { this.filterDraft={consultant:'',status:'',channel:''}; }
  readonly channels = computed(() => [...new Set(this.allReminders().map(reminder=>reminder.channel).filter((channel): channel is 'WHATSAPP'=>!!channel))]);
  readonly failed = signal(false);
  readonly calendarReminders = computed<CalendarBooking[]>(() => this.filteredReminders().flatMap(reminder => {
    const date = new Date(reminder.scheduledAt);
    if (isNaN(date.getTime())) return [];
    const memo = this.decorate(reminder);
    return [{ id: reminder.id, date: date.toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'}), startTime: date.toLocaleTimeString('en-GB',{timeZone:'Asia/Riyadh',hour:'2-digit',minute:'2-digit'}), status: reminder.status, title: reminder.title || (memo.memoType !== '—' ? memo.memoType : memo.caseNumber), description: memo.caseNumber + ' · ' + memo.clientName, customer: {fullName:memo.consultantName} }];
  }));
  openCalendarReminder(event:CalendarBooking) { const reminder=this.allReminders().find(item=>item.id===event.id); if (reminder) this.openMemo(this.decorate(reminder)); }
  readonly weekdays = WEEKDAY_NAMES_AR;
  readonly maxChips = MAX_CHIPS;
  readonly views: CalendarView[] = ['day', 'week', 'month', 'year'];

  private allReminders = signal<IConsultantReminder[]>([]);
  consultantOptions = signal<ILawyerOption[]>([]);
  selectedConsultantId = signal<string>('');
  view = signal<CalendarView>('month');
  anchor = signal<HijriParts>({ iYear: 0, iMonth: 0, iDay: 0 });
  loading = signal<boolean>(false);
  selectedMemo = signal<CalendarMemo | null>(null);
  showDialog = signal<boolean>(false);

  private get currentUser(): { role: string } | null {
    const raw = sessionStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  }
  get canFilterByConsultant(): boolean {
    const role = this.currentUser?.role ?? '';
    return role === 'ADMIN' || role === 'MODERATOR';
  }

  constructor(
    private data: Data,
    private router: Router,
    private hijri: HijriCalendar,
  ) {}

  ngOnInit(): void {
    this.anchor.set(this.hijri.todayParts());
    this.load();
    if (this.canFilterByConsultant) this.loadConsultants();
  }

  load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.data.get<{ data: IConsultantReminder[] }>('reminders/consultant').subscribe({
      next: (res) => {
        this.allReminders.set(res?.data ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.allReminders.set([]);
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  private loadConsultants(): void {
    this.data.get<{ data: ILawyerOption[] }>('cases/lawyers').subscribe((res) => {
      this.consultantOptions.set((res?.data ?? []).filter((u) => u.role === 'CONSULTANT'));
    });
  }

  // ── Conversion: Gregorian ISO → Hijri canonical "iYYYY-iMM-iDD" ──────────
  private toHijriKey(isoDate: string | null | undefined): string | null {
    if (!isoDate) return null;
    const m = moment(isoDate);
    if (!m.isValid()) return null;
    const y = m.iYear();
    const mo = String(m.iMonth() + 1).padStart(2, '0');
    const d = String(m.iDate()).padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }

  private formatDeadline(isoDate: string | null | undefined): string {
    if (!isoDate) return '—';
    const d = new Date(isoDate);
    return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
  }

  // ── Decoration ────────────────────────────────────────────────────────────
  private decorate(r: IConsultantReminder): CalendarMemo {
    const report = r.case?.sessionReports?.[0];
    // Court + case number are owned by the Case; the session report is a legacy fallback.
    return {
      reminder: r,
      caseNumber: r.case?.caseNumber ?? report?.caseNumber ?? r.case?.agencyNumber ?? '—',
      clientName: r.case?.customer?.fullName ?? '—',
      courtName: r.case?.courtName ?? report?.courtName ?? '—',
      consultantName: r.case?.consultant?.nameAr ?? r.case?.consultant?.name ?? '—',
      memoType: r.case?.memoType ?? '—',
      deadlineFormatted: this.formatDeadline(r.memoDeadline ?? r.case?.memoDeadline),
      hijriKey: this.toHijriKey(r.memoDeadline ?? r.case?.memoDeadline) ?? '',
      color: STATUS_COLORS[r.status] ?? '#64748b',
    };
  }

  // ── Bucketing ─────────────────────────────────────────────────────────────
  private filteredReminders = computed<IConsultantReminder[]>(() => {
    const id = this.selectedConsultantId();
    const query=this.search().trim().toLowerCase();
    return this.allReminders().filter(r => (!id || r.case?.consultantId === id) && (!this.status() || r.status === this.status()) && (!this.channel() || r.channel === this.channel()) && (!query || [r.title,r.content,r.case?.caseNumber,r.case?.agencyNumber,r.case?.consultant?.name,r.case?.consultant?.nameAr].some(value=>value?.toLowerCase().includes(query))));
  });

  private buckets = computed(() =>
    this.hijri.bucketBySession(
      this.filteredReminders(),
      (r) => this.toHijriKey(r.memoDeadline ?? r.case?.memoDeadline),
    ),
  );

  memosForDay(hijri: string): CalendarMemo[] {
    return (this.buckets().get(hijri) ?? []).map((r) => this.decorate(r));
  }

  hasMemos(hijri: string): boolean {
    return (this.buckets().get(hijri)?.length ?? 0) > 0;
  }

  // ── Computed views ────────────────────────────────────────────────────────
  weeks = computed<HijriDayCell[][]>(() => {
    const a = this.anchor();
    return a.iYear ? this.hijri.buildMonthGrid(a.iYear, a.iMonth) : [];
  });

  weekCells = computed<HijriDayCell[]>(() => {
    const a = this.anchor();
    return a.iYear ? this.hijri.buildWeek(a) : [];
  });

  dayCells = computed<CalendarMemo[]>(() => {
    const a = this.anchor();
    return a.iYear ? this.memosForDay(this.hijri.canonical(a)) : [];
  });

  yearMonths = computed<YearMonth[]>(() => {
    const a = this.anchor();
    if (!a.iYear) return [];
    const counts = new Map<number, number>();
    for (const r of this.filteredReminders()) {
      const key = this.toHijriKey(r.memoDeadline ?? r.case?.memoDeadline);
      if (!key) continue;
      const mo = Number(key.slice(5, 7));
      counts.set(mo, (counts.get(mo) ?? 0) + 1);
    }
    return this.hijri.monthsOfYear(a.iYear).map((mo) => ({
      ...mo,
      weeks: this.hijri.buildMonthGrid(mo.iYear, mo.iMonth),
      count: counts.get(mo.iMonth) ?? 0,
    }));
  });

  title = computed<string>(() => {
    const a = this.anchor();
    if (!a.iYear) return '';
    switch (this.view()) {
      case 'day': return this.hijri.dayLabel(a);
      case 'week': return this.hijri.weekLabel(a);
      case 'year': return `${a.iYear}`;
      default: return this.hijri.monthLabel(a.iYear, a.iMonth);
    }
  });

  // ── Navigation ────────────────────────────────────────────────────────────
  setView(v: CalendarView): void {
    this.view.set(v);
  }

  private step(delta: number): void {
    const a = this.anchor();
    switch (this.view()) {
      case 'day':
        this.anchor.set(this.hijri.addDays(a, delta)); break;
      case 'week':
        this.anchor.set(this.hijri.addDays(a, delta * 7)); break;
      case 'year':
        this.anchor.set(this.hijri.addYears(a, delta)); break;
      default: {
        const { iYear, iMonth } = this.hijri.addMonths(a.iYear, a.iMonth, delta);
        this.anchor.set({ iYear, iMonth, iDay: 1 });
      }
    }
  }

  prev(): void { this.step(-1); }
  next(): void { this.step(1); }
  goToday(): void { this.anchor.set(this.hijri.todayParts()); }

  openMonth(m: YearMonth): void {
    this.anchor.set({ iYear: m.iYear, iMonth: m.iMonth, iDay: 1 });
    this.view.set('month');
  }

  openDay(hijri: string): void {
    const parts = hijri.match(/^(\d{3,4})-(\d{1,2})-(\d{1,2})$/);
    if (!parts) return;
    this.anchor.set({ iYear: +parts[1], iMonth: +parts[2], iDay: +parts[3] });
    this.view.set('day');
  }

  // ── Dialog ────────────────────────────────────────────────────────────────
  openMemo(item: CalendarMemo, event?: Event): void {
    event?.stopPropagation();
    this.selectedMemo.set(item);
    this.showDialog.set(true);
  }

  viewCase(): void {
    const sel = this.selectedMemo();
    if (!sel) return;
    this.showDialog.set(false);
    navigateDashboard(this.router, ['/dashboard/content/client-cases', sel.reminder.caseId, 'edit']);
  }
}
