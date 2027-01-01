import { TranslateService } from '@ngx-translate/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { Auth } from '../../core/Servies/auth';
import { Data } from '../../core/Servies/data';
import { TaskCount } from '../../core/Servies/task-count';
import { IDataCase, CASE_TYPE_OPTIONS } from '../../core/Models/case.model';
import { activityActionLabel, activityResourceLabel } from '../../core/utils/activity-labels';
import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { DASHBOARD_MENU } from '../../core/utils/dashboard-menu';
import { CalendarGrid } from '../cases-calendar/calendar-grid';
import { registerLocaleData } from '@angular/common';
import arabicLocale from '@angular/common/locales/ar';

registerLocaleData(arabicLocale);

interface OverviewTask { id: string; title: string; status: string; dueDate: string | null; canChangeStatus: boolean; }
interface OverviewBooking { id: string; date: string; startTime: string; status: string; customer: { fullName: string }; service: { name_ar: string; name_en: string }; }
interface OverviewFinance { total: number; collected: number; outstanding: number; revenue: number; feesRevenue: number; consultingRevenue: number; unpaidContracts: number; }
type OverviewSection = 'kpis' | 'finance' | 'actions' | 'sessions' | 'tasks' | 'bookings' | 'prospects' | 'activity';
const OVERVIEW_SECTIONS: { id: OverviewSection; label: string; enabledAsset: string }[] = [
  { id: 'kpis', label: 'dashboard_v2_key_indicators', enabledAsset: '89d051793bf4ee55.svg' },
  { id: 'finance', label: 'dashboard_v2_sections_revenue', enabledAsset: 'e608ae28afa72cfc.svg' },
  { id: 'actions', label: 'dashboard_v2_quick_actions', enabledAsset: '16da289e09df2dc5.svg' },
  { id: 'sessions', label: 'dashboard_v2_upcoming_sessions', enabledAsset: 'e1f730a821648e1a.svg' },
  { id: 'tasks', label: 'task_scope_created', enabledAsset: '4e645ffc2a848b06.svg' },
  { id: 'bookings', label: 'dashboard_v2_consultation_bookings', enabledAsset: '55e2fc0d411005a0.svg' },
  { id: 'prospects', label: 'dashboard_v2_sections_prospects', enabledAsset: '5ca83148c06c1dcc.svg' },
  { id: 'activity', label: 'activity_logs', enabledAsset: 'a2941b22b1abd0cb.svg' },
];
interface OverviewPayload {
  counts: { tasks: number; activeCases: number; weekSessions: number; todaySessions: number; newCustomers: number | null; prevNewCustomers: number | null };
  sessions: IDataCase[]; tasks: OverviewTask[]; prospects: IDataCase[]; bookings: OverviewBooking[];
  activity: { id: string; action: string; resource: string; createdAt: string; user: { name: string } | null }[];
  finance: OverviewFinance | null;
}

/** The 1st of the current month as YYYY-MM-DD in local time, matching the "new customers this month" count. */
function firstOfMonthIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
}

/** Controls inside a card keep their own click behavior instead of opening the card's page. */
const CARD_CONTROLS = 'a, button, input, label, select, textarea';

@Component({ selector: 'app-overview', standalone: false, templateUrl: './overview.html', styleUrl: './overview.scss' })
export class Overview implements OnInit, OnDestroy {
  readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly calendar = inject(CalendarGrid);
  private readonly translate = inject(TranslateService);
  readonly language = toSignal(this.translate.onLangChange.pipe(map(event => event.lang)), { initialValue: this.translate.currentLang || 'ar' });
  text(key: string) { return this.translate.instant(key); }
  private readonly api = inject(Data);
  private readonly taskCount = inject(TaskCount);
  private overviewRequest?: Subscription;
  readonly overview = signal<OverviewPayload | null>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly months = signal(6);
  readonly pendingTask = signal<string | null>(null);
  readonly pendingProspect = signal<string | null>(null);
  readonly today = new Date();
  readonly expandedDays = signal<Set<string>>(new Set());
  @ViewChild('sectionsDialog') private sectionsDialog!: ElementRef<HTMLDialogElement>;
  readonly hiddenSections = signal<ReadonlySet<OverviewSection>>(new Set());
  readonly sectionsTab = signal<'widgets' | 'shortcuts'>('widgets');
  readonly pinnedRoutes = signal<ReadonlySet<string>>(new Set());
  readonly availableShortcuts = computed(() => DASHBOARD_MENU.filter(item =>
    !item.exact && item.roles.includes(this.auth.currentUser()?.role ?? '')));
  readonly pinnedShortcuts = computed(() => this.availableShortcuts().filter(item => this.pinnedRoutes().has(item.route)));
  readonly availableSections = computed(() => OVERVIEW_SECTIONS.filter(section =>
    (section.id !== 'finance' || this.auth.currentUser()?.role === 'ADMIN') &&
    (section.id !== 'bookings' || this.frontDesk()) &&
    (section.id !== 'activity' || this.auth.currentUser()?.role === 'ADMIN')));

  sectionVisible(section: OverviewSection): boolean { return !this.hiddenSections().has(section); }
  openSections() { this.sectionsDialog.nativeElement.showModal(); }

  /** Opens a card's results page, unless the click came from a control inside the card. */
  openCard(event: Event, commands: unknown[], queryParams?: Record<string, string>) {
    const target = event.target as HTMLElement;
    if (target !== event.currentTarget && target.closest(CARD_CONTROLS)) return;
    navigateDashboard(this.router, commands, queryParams ? { queryParams } : undefined);
  }

  /** Sessions cards open this week's calendar, starting from today. Receptionists have no calendar, so they get the case list. */
  openSessions(event: Event) {
    if (this.auth.currentUser()?.role === 'RECEPTIONIST') {
      this.openCard(event, ['/dashboard/content/client-cases']);
      return;
    }
    this.openCard(event, ['/dashboard/content/cases-calendar'], { day: this.calendar.todayHijri(), view: 'week' });
  }

  /** The new-customers card counts customers created since the 1st of this month. */
  openNewCustomers(event: Event) {
    this.openCard(event, ['/dashboard/content/customers'], { createdFrom: firstOfMonthIso() });
  }
  closeSections() { this.sectionsDialog.nativeElement.close(); }
  toggleSection(section: OverviewSection) {
    if (!this.availableSections().some(item => item.id === section)) return;
    const hidden = new Set(this.hiddenSections());
    hidden.has(section) ? hidden.delete(section) : hidden.add(section);
    this.hiddenSections.set(hidden);
    try { localStorage.setItem(this.preferencesKey(), JSON.stringify([...hidden])); } catch { /* The current view still works when storage is unavailable. */ }
  }
  private preferencesKey(): string { return `dashboard-v2:overview:${this.auth.currentUser()?.id}:hidden`; }
  toggleShortcut(route: string) {
    if (!this.availableShortcuts().some(item => item.route === route)) return;
    const pinned = new Set(this.pinnedRoutes());
    pinned.has(route) ? pinned.delete(route) : pinned.add(route);
    this.pinnedRoutes.set(pinned);
    try { localStorage.setItem(this.preferencesKey() + ':shortcuts', JSON.stringify([...pinned])); } catch { /* Keep the current selection usable. */ }
  }
  private restoreSections() {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.preferencesKey() + ':shortcuts') || '[]');
      if (Array.isArray(saved)) this.pinnedRoutes.set(new Set(this.availableShortcuts().filter(item => saved.includes(item.route)).map(item => item.route)));
    } catch { /* Ignore malformed shortcut preferences. */ }
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.preferencesKey()) || '[]');
      if (Array.isArray(saved)) this.hiddenSections.set(new Set(OVERVIEW_SECTIONS.filter(section => saved.includes(section.id)).map(section => section.id)));
    } catch { /* Ignore invalid or unavailable browser storage. */ }
  }
  taskVisible = false;
  customerVisible = false;
  bookingVisible = false;
  articleVisible = false;
  readonly manager = computed(() => ['ADMIN', 'MODERATOR'].includes(this.auth.currentUser()?.role));
  readonly frontDesk = computed(() => this.manager() || this.auth.currentUser()?.role === 'RECEPTIONIST');
  readonly sessionsByDay = computed(() => {
    const groups = new Map<string, IDataCase[]>();
    for (const session of this.overview()?.sessions ?? []) {
      const day = new Date(session.sessionDate!).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
      groups.set(day, [...(groups.get(day) ?? []), session]);
    }
    return [...groups].slice(0, 3).map(([day, sessions]) => ({ day, sessions }));
  });
  readonly periods = [{ months: 3, label: 'dashboard_v2_3_months' }, { months: 6, label: 'dashboard_v2_6_months' }, { months: 12, label: 'view_year' }];
  readonly periodLabel = computed(() => this.months() === 12 ? 'سنة' : `${this.months()} شهور`);
  readonly greeting = toSignal(this.translate.stream(Number(new Intl.DateTimeFormat('en', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Riyadh' }).format(this.today)) < 12 ? 'dashboard_v2_good_morning' : 'dashboard_v2_good_evening'), { initialValue: '' });
  /** Month-over-month change in new customers, as a whole percentage (null when there is no baseline). */
  readonly customersDelta = computed(() => {
    const counts = this.overview()?.counts;
    if (counts?.newCustomers == null || !counts.prevNewCustomers) return null;
    return Math.round((counts.newCustomers - counts.prevNewCustomers) / counts.prevNewCustomers * 100);
  });
  readonly customersDeltaLabel = computed(() => {
    this.language();
    const delta = this.customersDelta();
    return delta === null ? this.text('dashboard_v2_during_this_month') : this.language() === 'ar' ? `${delta > 0 ? '+' : ''}${delta}٪ عن الشهر اللي فات` : `${delta > 0 ? '+' : ''}${delta}% vs last month`;
  });
  readonly collectedPercent = computed(() => {
    const finance = this.overview()?.finance;
    return finance?.total ? Math.min(100, Math.max(0, finance.collected / finance.total * 100)) : 0;
  });
  readonly consultingPercent = computed(() => this.overview()?.finance?.revenue ? 100 - this.feesPercent() : 0);
  readonly feesPercent = computed(() => {
    const finance = this.overview()?.finance;
    return finance?.revenue ? finance.feesRevenue / finance.revenue * 100 : 0;
  });

  ngOnInit() { this.restoreSections(); this.load(); }
  ngOnDestroy() { this.overviewRequest?.unsubscribe(); }

  load() {
    this.overviewRequest?.unsubscribe();
    this.loading.set(true);
    this.failed.set(false);
    this.overviewRequest = this.api.get<{ data: OverviewPayload }>('dashboard/overview', { months: this.months() }).subscribe({
      next: response => {
        const initialLoad = this.overview() === null;
        this.overview.set(response.data);
        if (initialLoad && this.sessionsByDay()[0]) this.expandedDays.set(new Set([this.sessionsByDay()[0].day]));
        this.loading.set(false);
      },
      error: () => { this.failed.set(true); this.loading.set(false); },
    });
  }

  setPeriod(months: number) { this.months.set(months); this.load(); }

  toggleDay(day: string) {
    const expanded = new Set(this.expandedDays());
    expanded.has(day) ? expanded.delete(day) : expanded.add(day);
    this.expandedDays.set(expanded);
  }

  toggleTask(task: OverviewTask) {
    this.pendingTask.set(task.id);
    this.api.patch(`tasks/${task.id}/progress`, { status: task.status === 'DONE' ? 'TODO' : 'DONE' }).subscribe({
      next: () => { this.pendingTask.set(null); this.taskCount.refresh(); this.load(); },
      error: () => this.pendingTask.set(null),
    });
  }

  convertProspect(prospect: IDataCase) {
    this.pendingProspect.set(prospect.id);
    this.api.patch(`cases/${prospect.id}`, { isRealCustomer: true }).subscribe({
      next: () => { this.pendingProspect.set(null); this.load(); },
      error: () => this.pendingProspect.set(null),
    });
  }

  readonly actionLabel = activityActionLabel;
  readonly resourceLabel = activityResourceLabel;

  countLabel(count: number): string {
    return this.language() === 'en' ? `${count} ${count === 1 ? 'case' : 'cases'}` : count === 1 ? 'قضية واحدة' : count === 2 ? 'قضيتان' : `${count} قضايا`;
  }

  dueLabel(task: OverviewTask): string {
    if (task.status === 'DONE') return this.text('dashboard_v2_completed');
    if (!task.dueDate) return this.text('dashboard_v2_no_due_date');
    const day = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
    const due = day(new Date(task.dueDate));
    if (due <= day(this.today)) return this.text('contract_day');
    if (due === day(new Date(this.today.getTime() + 86400000))) return this.text('dashboard_v2_tomorrow');
    return new Date(task.dueDate).toLocaleDateString(this.language(), { calendar: 'islamic-umalqura', numberingSystem: 'latn', day: 'numeric', month: 'long', timeZone: 'Asia/Riyadh' });
  }

  caseType(session: IDataCase): string {
    return session.otherCaseType || CASE_TYPE_OPTIONS.find(option => option.value === session.caseType)?.label || session.caseType;
  }
}
