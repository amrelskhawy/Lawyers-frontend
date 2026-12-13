import { navigateDashboard } from '../../../core/utils/dashboard-navigation';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { Data } from '../../../core/Servies/data';
import { Auth } from '../../../core/Servies/auth';
import { IDataCustomer } from '../../../core/Models/customers.model';
import { CASE_DEGREE_OPTIONS, CASE_TYPE_OPTIONS, IDataCase } from '../../../core/Models/case.model';
import { format12h } from '../../../core/utils/time-format';

type Tab = 'cases' | 'fees' | 'bookings';
type BookingStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

interface FeeContract {
  id: string;
  contractNumber: string | null;
  contractDate: string | null;
  totalFees: string | number | null;
  secondPartySignedAt: string | null;
  sentToClientAt?: string | null;
  createdAt: string;
}

interface Booking {
  id: string;
  date: string | null;
  startTime: string | null;
  status: BookingStatus;
  service?: { name_ar?: string; name_en?: string } | null;
}

interface CalendarDay { key: string; day: number; inMonth: boolean; bookings: Booking[] }

const PAGE_SIZE = 10;
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const WEEKDAYS_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export const BOOKING_STATUS: Record<BookingStatus, { label: string; color: string; soft: string }> = {
  PENDING: { label: 'قيد الانتظار', color: '#7f4c00', soft: '#ece0bb' },
  CONFIRMED: { label: 'مؤكد', color: '#1d4e89', soft: '#eaf1fb' },
  COMPLETED: { label: 'مكتمل', color: '#1f6b45', soft: '#e6f4ec' },
  CANCELLED: { label: 'ملغي', color: '#a23b2c', soft: '#fbe9e7' },
};

/** Local YYYY-MM-DD key for a date (calendar cells and booking dates share it). */
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Client details — Figma "تفاصيل العميل" (335:36052 cases, 907:145807 fees, 957:161174 bookings). */
@Component({
  selector: 'app-client-details',
  standalone: false,
  templateUrl: './client-details.html',
  styleUrl: './client-details.scss',
})
export class ClientDetails implements OnInit {
  private readonly api = inject(Data);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly canReadReports = ['ADMIN', 'MODERATOR'].includes(inject(Auth).currentUser()?.role);

  readonly customerId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly customer = signal<IDataCustomer | null>(null);
  readonly loading = signal(true);
  readonly tab = signal<Tab>('cases');

  readonly cases = signal<IDataCase[]>([]);
  readonly fees = signal<FeeContract[]>([]);
  readonly bookings = signal<Booking[]>([]);

  // Header menu, row menus and dialogs.
  readonly headerMenu = signal(false);
  readonly rowMenu = signal<string | null>(null);
  readonly editVisible = signal(false);
  readonly editData = signal<IDataCustomer | null>(null);
  readonly createCaseVisible = signal(false);
  readonly remindersVisible = signal(false);
  readonly remindersCase = signal<IDataCase | null>(null);
  readonly paymentsVisible = signal(false);
  readonly paymentsCaseId = signal<string | null>(null);
  readonly paymentsContractId = signal<string | null>(null);
  readonly confirmDelete = signal<{ kind: 'customer' | 'case' | 'fee'; id: string } | null>(null);

  // ── Header ──────────────────────────────────────────────────────────────
  readonly initials = computed(() =>
    (this.customer()?.fullName ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join(' '));
  readonly clientCode = computed(() => 'CL-' + this.customerId.replace(/-/g, '').slice(0, 4).toUpperCase());
  readonly isConfirmed = computed(() => this.cases().some(c => c.isRealCustomer));
  readonly createdLabel = computed(() => this.formatDateTime(this.customer()?.createdAt));

  // ── Cases tab ───────────────────────────────────────────────────────────
  readonly caseTypes = CASE_TYPE_OPTIONS;
  readonly caseSearch = signal('');
  readonly caseStatus = signal('');
  readonly caseLawyer = signal('');
  readonly caseType = signal('');
  readonly casePage = signal(1);
  readonly caseStatuses = [
    { value: 'ACTIVE', label: 'قيد المتابعة' },
    { value: 'UNSCHEDULED', label: 'غير مجدولة' },
    { value: 'CLOSED', label: 'مكتملة' },
  ];
  readonly lawyers = computed(() => [...new Set(this.cases().map(c => this.lawyerName(c)).filter(n => n !== '—'))]);
  readonly filteredCases = computed(() => {
    const q = this.caseSearch().trim().toLowerCase();
    return this.cases().filter(c =>
      (!this.caseStatus() || this.caseStatusKey(c) === this.caseStatus()) &&
      (!this.caseLawyer() || this.lawyerName(c) === this.caseLawyer()) &&
      (!this.caseType() || c.caseType === this.caseType()) &&
      (!q || [this.caseTypeLabel(c), this.lawyerName(c), c.consultantName, c.agencyNumber, c.caseNumber, c.courtName]
        .some(v => (v ?? '').toLowerCase().includes(q))));
  });
  readonly pagedCases = computed(() => this.page(this.filteredCases(), this.casePage()));

  // ── Fees tab ────────────────────────────────────────────────────────────
  readonly feeSearch = signal('');
  readonly feeMonth = signal('');
  readonly feeStatus = signal('');
  readonly feePage = signal(1);
  readonly filteredFees = computed(() => {
    const q = this.feeSearch().trim().toLowerCase();
    return this.fees().filter(f =>
      (!this.feeStatus() || this.feeStatusLabel(f) === this.feeStatus()) &&
      (!this.feeMonth() || (f.contractDate ?? '').startsWith(this.feeMonth())) &&
      (!q || (f.contractNumber ?? f.id).toLowerCase().includes(q) || (this.customer()?.fullName ?? '').toLowerCase().includes(q)));
  });
  readonly pagedFees = computed(() => this.page(this.filteredFees(), this.feePage()));

  // ── Bookings tab (month calendar + selected day) ────────────────────────
  readonly bookingStatus = BOOKING_STATUS;
  readonly weekdays = WEEKDAYS_AR;
  readonly month = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  readonly selectedDay = signal(dayKey(new Date()));
  readonly bookingSearch = signal('');
  readonly bookingStatusFilter = signal('');
  readonly monthLabel = computed(() => `${MONTHS_AR[this.month().getMonth()]} ${this.month().getFullYear()}`);
  readonly visibleBookings = computed(() => {
    const q = this.bookingSearch().trim().toLowerCase();
    return this.bookings().filter(b =>
      (!this.bookingStatusFilter() || b.status === this.bookingStatusFilter()) &&
      (!q || this.bookingTitle(b).toLowerCase().includes(q)));
  });
  private readonly bookingsByDay = computed(() => {
    const byDay = new Map<string, Booking[]>();
    for (const b of this.visibleBookings()) {
      if (!b.date) continue;
      const key = dayKey(new Date(b.date));
      byDay.set(key, [...(byDay.get(key) ?? []), b]);
    }
    byDay.forEach(list => list.sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? '')));
    return byDay;
  });
  /** Six-or-fewer Sunday-first weeks covering the shown month. */
  readonly weeks = computed<CalendarDay[][]>(() => {
    const first = this.month();
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
    const weeks: CalendarDay[][] = [];
    for (let w = 0; w < 6; w++) {
      const week: CalendarDay[] = [];
      for (let d = 0; d < 7; d++) {
        const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
        const key = dayKey(date);
        week.push({ key, day: date.getDate(), inMonth: date.getMonth() === first.getMonth(), bookings: this.bookingsByDay().get(key) ?? [] });
      }
      if (w > 0 && !week.some(c => c.inMonth)) break;
      weeks.push(week);
    }
    return weeks;
  });
  readonly monthCounts = computed(() => {
    const counts = { PENDING: 0, COMPLETED: 0, CANCELLED: 0, CONFIRMED: 0 } as Record<BookingStatus, number>;
    const m = this.month();
    for (const b of this.visibleBookings()) {
      const d = b.date ? new Date(b.date) : null;
      if (d && d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear()) counts[b.status]++;
    }
    return counts;
  });
  readonly dayBookings = computed(() => this.bookingsByDay().get(this.selectedDay()) ?? []);
  readonly selectedDayLabel = computed(() => {
    const [y, m, d] = this.selectedDay().split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return `${WEEKDAYS_AR[date.getDay()]}، ${d} ${MONTHS_AR[m - 1]}`;
  });

  ngOnInit() {
    const initialTab = this.route.snapshot.queryParamMap.get('tab');
    if (initialTab === 'bookings' || (initialTab === 'fees' && this.canReadReports)) this.tab.set(initialTab);
    this.load();
  }

  private load() {
    const id = this.customerId;
    const list = <T>(obs: ReturnType<Data['get']>) => obs.pipe(map((r: any) => (r?.data ?? []) as T[]), catchError(() => of([] as T[])));
    forkJoin({
      customer: this.api.get<any>(`customers/${id}`).pipe(map(r => r?.data as IDataCustomer), catchError(() => of(null))),
      cases: list<IDataCase>(this.api.get('cases', { customerId: id, page: 1, limit: 100 })),
      fees: this.canReadReports ? list<FeeContract>(this.api.get(`lawyer-fees-contracts/by-customer/${id}`)) : of([]),
      bookings: list<Booking>(this.api.get('bookings', { customerId: id })),
    }).subscribe(({ customer, cases, fees, bookings }) => {
      this.customer.set(customer);
      this.cases.set(cases);
      this.fees.set(fees);
      this.bookings.set(bookings);
      this.loading.set(false);
      // Open the calendar on the month of the next (or latest) booking.
      const upcoming = bookings.filter(b => b.date).map(b => new Date(b.date!)).sort((a, b) => a.getTime() - b.getTime());
      const target = upcoming.find(d => d >= new Date()) ?? upcoming[upcoming.length - 1];
      if (target) {
        this.month.set(new Date(target.getFullYear(), target.getMonth(), 1));
        this.selectedDay.set(dayKey(target));
      }
    });
  }

  reloadCases() {
    this.api.get<any>('cases', { customerId: this.customerId, page: 1, limit: 100 })
      .subscribe({ next: r => this.cases.set(r?.data ?? []) });
  }

  private reloadFees() {
    this.api.get<any>(`lawyer-fees-contracts/by-customer/${this.customerId}`)
      .subscribe({ next: r => this.fees.set(r?.data ?? []) });
  }

  private page<T>(rows: T[], page: number): T[] {
    return rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  }

  pageCount(total: number) { return Math.max(1, Math.ceil(total / PAGE_SIZE)); }
  rangeStart(total: number, page: number) { return total ? (page - 1) * PAGE_SIZE + 1 : 0; }
  rangeEnd(total: number, page: number) { return Math.min(total, page * PAGE_SIZE); }

  setTab(tab: Tab) {
    if (tab === 'fees' && !this.canReadReports) return;
    this.tab.set(tab); this.rowMenu.set(null);
    navigateDashboard(this.router, [], { relativeTo: this.route, queryParams: { tab }, replaceUrl: true });
  }

  // ── Labels ──────────────────────────────────────────────────────────────
  caseTypeLabel(c: IDataCase) {
    return c.caseType === 'OTHER' && c.otherCaseType ? c.otherCaseType : CASE_TYPE_OPTIONS.find(t => t.value === c.caseType)?.label ?? '—';
  }
  caseDegreeLabel(c: IDataCase) {
    if (!c.caseDegree) return '—';
    return c.caseDegree === 'OTHER' && c.otherDegreeText ? c.otherDegreeText : CASE_DEGREE_OPTIONS.find(d => d.value === c.caseDegree)?.label ?? '—';
  }
  lawyerName(c: IDataCase) { return c.tempLawyerName || c.preferredLawyerName || c.preferredLawyer?.name || '—'; }
  consultantName(c: IDataCase) { return c.tempConsultantName || c.consultantName || c.consultant?.name || '—'; }
  sourceLabel(c: IDataCase) { return c.isCompany ? 'الشركة' : c.sourceLawyer?.name ?? '—'; }
  caseStatusKey(c: IDataCase) { return c.completedAt ? 'CLOSED' : c.sessionDate ? 'ACTIVE' : 'UNSCHEDULED'; }
  caseStatusLabel(c: IDataCase) { return this.caseStatuses.find(s => s.value === this.caseStatusKey(c))!.label; }
  sessionLabel(c: IDataCase) {
    if (!c.sessionDate) return '—';
    const date = this.formatDate(c.sessionDate);
    return c.sessionTime ? `${date} · ${format12h(c.sessionTime, 'ar')}` : date;
  }

  feeStatusLabel(f: FeeContract) { return f.secondPartySignedAt ? 'موقّع' : f.sentToClientAt ? 'مرسل' : 'مسودة'; }
  feeTotal(f: FeeContract) {
    if (f.totalFees == null || f.totalFees === '') return '—';
    return `${Number(f.totalFees).toLocaleString('en-US')} ر.س`;
  }

  bookingTitle(b: Booking) { return b.service?.name_ar || b.service?.name_en || 'حجز'; }
  bookingTime(b: Booking) { return b.startTime ? format12h(b.startTime, 'ar') : '—'; }
  bookingDate(b: Booking) {
    if (!b.date) return '—';
    const d = new Date(b.date);
    return `${WEEKDAYS_AR[d.getDay()]}، ${d.getDate()} ${MONTHS_AR[d.getMonth()]} ${d.getFullYear()}`;
  }
  firstName() { return (this.customer()?.fullName ?? '').trim().split(/\s+/)[0] ?? ''; }

  formatDate(value: string | null | undefined) {
    if (!value) return '—';
    const d = new Date(value);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }
  formatDateTime(value: string | null | undefined) {
    if (!value) return '—';
    const d = new Date(value);
    return `${this.formatDate(value)} · ${format12h(`${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, 'ar')}`;
  }

  // ── Calendar ────────────────────────────────────────────────────────────
  shiftMonth(delta: number) {
    const m = this.month();
    this.month.set(new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }
  selectDay(day: CalendarDay) { this.selectedDay.set(day.key); }

  // ── Actions ─────────────────────────────────────────────────────────────
  editCustomer() {
    this.headerMenu.set(false);
    this.editData.set(this.customer());
    this.editVisible.set(true);
  }
  onCustomerSaved() {
    this.editVisible.set(false);
    this.editData.set(null);
    this.api.get<any>(`customers/${this.customerId}`).subscribe({ next: r => this.customer.set(r?.data ?? this.customer()) });
  }

  toggleRowMenu(id: string, event: Event) {
    event.stopPropagation();
    this.rowMenu.set(this.rowMenu() === id ? null : id);
  }
  closeMenus() { this.rowMenu.set(null); this.headerMenu.set(false); }

  openCase(c: IDataCase) { navigateDashboard(this.router, ['/dashboard/content/client-cases', c.id]); }
  sessionReports(c: IDataCase) { navigateDashboard(this.router, ['/dashboard/content/session-reports', c.id]); }
  fieldVisits(c: IDataCase) { navigateDashboard(this.router, ['/dashboard/content/field-visit-reports', c.id]); }
  caseFees(c: IDataCase) { navigateDashboard(this.router, ['/dashboard/content/lawyer-fees-contract/case', c.id]); }
  casePayments(c: IDataCase) { this.paymentsContractId.set(null); this.paymentsCaseId.set(c.id); this.paymentsVisible.set(true); this.rowMenu.set(null); }
  caseReminders(c: IDataCase) { this.remindersCase.set(c); this.remindersVisible.set(true); this.rowMenu.set(null); }
  driveFolder() {
    const folder = this.customer() as (IDataCustomer & { caseReportsFolderId?: string | null }) | null;
    return folder?.caseReportsFolderId ? `https://drive.google.com/drive/folders/${folder.caseReportsFolderId}` : null;
  }
  onCaseCreated(c: IDataCase) { this.createCaseVisible.set(false); navigateDashboard(this.router, ['/dashboard/content/client-cases', c.id, 'edit']); }

  newFee() { navigateDashboard(this.router, ['/dashboard/content/lawyer-fees-contract', 'new']); }
  editFee(f: FeeContract) { navigateDashboard(this.router, ['/dashboard/content/lawyer-fees-contract', f.id]); }
  feePayments(f: FeeContract) { this.paymentsCaseId.set(null); this.paymentsContractId.set(f.id); this.paymentsVisible.set(true); }
  openBookings() { navigateDashboard(this.router, ['/dashboard/content/reservations']); }

  askDelete(kind: 'customer' | 'case' | 'fee', id: string) { this.closeMenus(); this.confirmDelete.set({ kind, id }); }
  onDeleteConfirmed(status: string) {
    const target = this.confirmDelete();
    this.confirmDelete.set(null);
    if (status !== 'delete' || !target) return;
    if (target.kind === 'customer') {
      this.api.delete(`customers/${target.id}`).subscribe(() => navigateDashboard(this.router, ['/dashboard/content/customers']));
    } else if (target.kind === 'case') {
      this.api.delete(`cases/${target.id}`).subscribe(() => this.reloadCases());
    } else {
      this.api.delete(`lawyer-fees-contracts/${target.id}`).subscribe(() => this.reloadFees());
    }
  }
}
