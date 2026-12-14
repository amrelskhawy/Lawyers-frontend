import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { Component, HostListener, OnInit, computed, signal, TemplateRef, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import {
  CaseAssignmentStatus, CASE_DEGREE_OPTIONS, CASE_TYPE_OPTIONS, IDataCase,
  caseDegreeLabel, caseSessionLabel, caseSourceLabel, caseStatus, caseTypeLabel,
} from '../../core/Models/case.model';
import { canonicalToPickerHijri, gregorianToPickerHijri } from '../../core/utils/hijri-format';
import { format12h } from '../../core/utils/time-format';
import { DashboardCrudPage, PageMeta } from '../dashboard-crud-page/dashboard-crud-page';
import { Data } from '../../core/Servies/data';
import { SoundService } from '../../core/Servies/sound';
import { IColumn } from '../types/shared';

@Component({
  selector: 'app-client-cases',
  standalone: false,
  templateUrl: './client-cases.html',
  styleUrl: './client-cases.scss',
})
export class ClientCases implements OnInit {
  @ViewChild(DashboardCrudPage) crudPage!: DashboardCrudPage;
  @ViewChild('consultantCell', { static: true }) consultantCell!: TemplateRef<any>;
  @ViewChild('lawyerCell', { static: true }) lawyerCell!: TemplateRef<any>;
  @ViewChild('degreeCell', { static: true }) degreeCell!: TemplateRef<any>;
  @ViewChild('statusCell', { static: true }) statusCell!: TemplateRef<any>;

  columnTemplates: { [columnValue: string]: TemplateRef<any> } = {};

  constructor(
    private translate: TranslateService,
    private router: Router,
    private route: ActivatedRoute,
    private data: Data,
    private sound: SoundService,
  ) { }

  /** Server-side filters merged into every cases request (e.g. ?lawyerId=… from the Users page). */
  casesFilter = signal<{ [key: string]: any }>({});
  /** Display name of the user whose cases we're filtered to (drives the "filtered by" banner). */
  filterAssigneeName = signal<string>('');
  /** Degree label when the filter also narrows to a single litigation degree. */
  filterDegreeLabel = signal<string>('');

  /** Guards the pending-assignment chime so it fires only on the first page load,
   *  not on the silent refreshes that follow an accept/reject. */
  private firstLoad = true;
  /** How many cases in the current user's slot are still awaiting accept/reject.
   *  Drives the always-visible banner (the chime can be blocked by the browser). */
  pendingCount = signal<number>(0);

  /** Label for the "no degree yet" scope the Users page can hand over. */
  private static readonly UNASSIGNED_DEGREE_LABEL = 'غير محدد';

  /** Fixed split of this table, from the route: potential customers vs confirmed cases. */
  isPotential = false;
  /** Open (not completed) cases in the current scope, from the degree counts the list returns. */
  openCount = signal<number | null>(null);
  closedCount = signal<number | null>(null);
  /** Shown on the confirmed-cases page only (Figma 436:48749). */
  tasksCount = signal<number | null>(null);
  lawyers = signal<{ id: string; name: string }[]>([]);
  readonly caseTypes = CASE_TYPE_OPTIONS;
  /** "Status" filter: every scope the cases endpoint can narrow to. */
  readonly statusOptions = [
    { value: '', label: 'كل الحالات' },
    { value: 'unscheduled', label: 'غير مجدولة' },
    { value: 'closed', label: 'مكتملة' },
  ];
  rowMenu = signal<string | null>(null);
  /** Viewport position of the open row menu, under its trigger and aligned to its left edge. */
  rowMenuAt = signal({ top: 0, left: 0 });

  columns: IColumn[] = [];
  searchFields = [
    'customerName',
    'assignedConsultantName',
    'assignedLawyerName',
    'sourceLawyerName',
    'caseTypeLabel',
    'caseDegreeLabel',
    'caseDate',
    'nextSessionDateFormatted',
    'otherCaseType'
  ];
  visibelform = signal<boolean>(false);
  visibelReminders = signal<boolean>(false);
  visibelReject = signal<boolean>(false);
  visibelPayments = signal<boolean>(false);
  paymentsCaseId = signal<string | null>(null);
  selectedCase = signal<IDataCase | null>(null);
  rejectTarget = signal<IDataCase | null>(null);

  get currentUser(): any {
    const raw = sessionStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  }
  get role(): string { return this.currentUser?.role ?? ''; }
  // "isLawyer" historically means "an assignee role" (lawyer OR consultant) — kept for
  // shared gating (add button, delete, reports). Slot-specific logic uses mySlotStatus().
  get isLawyer(): boolean { return this.role === 'LAWYER' || this.role === 'CONSULTANT'; }
  get isConsultantRole(): boolean { return this.role === 'CONSULTANT'; }
  get isReceptionist(): boolean { return this.role === 'RECEPTIONIST'; }

  /**
   * The assignment status of the slot the current user owns:
   * a CONSULTANT acts on the consultant slot, a LAWYER on the lawyer slot.
   * Staff roles own no slot, so this returns null for them.
   */
  mySlotStatus(item: IDataCase): CaseAssignmentStatus | null {
    if (this.role === 'CONSULTANT') return item.consultantAssignmentStatus ?? 'UNASSIGNED';
    if (this.role === 'LAWYER') return item.assignmentStatus ?? 'UNASSIGNED';
    return null;
  }
  get canAssign(): boolean { return ['ADMIN', 'MODERATOR', 'RECEPTIONIST'].includes(this.role); }
  get canViewReports(): boolean { return ['ADMIN', 'MODERATOR', 'LAWYER', 'CONSULTANT'].includes(this.role); }
  get canManageFeesContract(): boolean { return ['ADMIN', 'MODERATOR'].includes(this.role); }
  /**
   * Who brought the client in is attribution used for the financial split, so
   * it stays with the staff who own that split — assignees don't see it.
   */
  get canViewSourceLawyer(): boolean { return ['ADMIN', 'MODERATOR'].includes(this.role); }

  dataMapper = (item: IDataCase, index: number) => ({
    ...item,
    index: index + 1,
    customerName: item.customer?.fullName ?? '',
    caseTypeLabel: caseTypeLabel(item),
    caseDegreeLabel: item.caseDegree ? caseDegreeLabel(item) : '',
    // Hijri date for the mobile card; the desktop table shows sessionLabel.
    nextSessionDateFormatted: this.formatNextSessionDate(item),
    sessionLabel: caseSessionLabel(item),
    status: caseStatus(item),
    sourceLabel: caseSourceLabel(item),
    assignedLawyerName: item.preferredLawyerName ?? item.preferredLawyer?.name ?? '',
    assignedConsultantName: item.consultantName ?? item.consultant?.name ?? '',
    // Who covers each slot while its holder is away — shown under the name.
    standInLawyerName: item.tempLawyerName ?? item.tempLawyer?.name ?? '',
    standInConsultantName: item.tempConsultantName ?? item.tempConsultant?.name ?? '',
    // Empty for company-sourced clients — they have no bringing lawyer.
    sourceLawyerName: item.sourceLawyer?.name ?? '',
  });

  /** "1448 / 01 / 09 - 9:00 AM" — Hijri session date plus the 12h session time. */
  private formatNextSessionDate(item: IDataCase): string {
    const date = item.sessionHijriDate
      ? canonicalToPickerHijri(item.sessionHijriDate)
      : item.sessionDate
        ? gregorianToPickerHijri(item.sessionDate)
        : '';
    if (!date) return this.translate.instant('no_session_date');
    return item.sessionTime ? `${date} - ${format12h(item.sessionTime)}` : date;
  }

  ngOnInit() {
    // Fixed server-side filter carried on the route data — splits this same table
    // into "Client Cases" (isRealCustomer=true) and "Customer Meetings" (=false).
    // Always applied, and merged under any user filter picked up below.
    const fixedFilter: { [key: string]: any } = this.route.snapshot.data['fixedFilter'] ?? {};

    // Pick up a user filter handed over from the Users page (?lawyerId=…). Read
    // synchronously here (parent ngOnInit runs before the crud-page child's first
    // fetch) so the very first load is already scoped to that user.
    const lawyerId = this.route.snapshot.queryParamMap.get('lawyerId');
    if (lawyerId) {
      const filter: { [key: string]: any } = { ...fixedFilter, lawyerId };
      // Optional degree scope, e.g. when a per-degree badge was clicked.
      const caseDegree = this.route.snapshot.queryParamMap.get('caseDegree');
      if (caseDegree) {
        filter['caseDegree'] = caseDegree;
        this.filterDegreeLabel.set(this.degreeLabelFor(caseDegree));
      }
      // Optional closed-only scope, e.g. when the Users page "closed cases" badge was clicked.
      if (this.route.snapshot.queryParamMap.get('onlyClosed') === 'true') {
        filter['onlyClosed'] = 'true';
      }
      this.casesFilter.set(filter);
      this.filterAssigneeName.set(this.route.snapshot.queryParamMap.get('assigneeName') ?? '');
    } else if (Object.keys(fixedFilter).length) {
      this.casesFilter.set({ ...fixedFilter });
    }

    this.isPotential = fixedFilter['isRealCustomer'] === 'false';
    this.columns = [
      { key: 'case_type', value: 'caseTypeLabel', minWidth: '131px' },
      { key: 'اسم العميل', value: 'customerName', minWidth: '130px' },
      { key: 'dashboard_v2_responsible_lawyer', value: 'assignedLawyerName', minWidth: '120px' },
      { key: 'dashboard_v2_assigned_consultant', value: 'assignedConsultantName', minWidth: '125px' },
      { key: 'case_degree', value: 'caseDegreeLabel', minWidth: '115px' },
      ...(this.canViewSourceLawyer ? [{ key: 'dashboard_v2_customer_source', value: 'sourceLabel', minWidth: '90px' }] : []),
      { key: 'حالة الطلب', value: 'status', minWidth: '110px', sortable: false },
      { key: 'dashboard_v2_session_date', value: 'sessionLabel', minWidth: '150px' },
    ];
    // Searching a hidden column would leak it back, so drop the field too.
    if (!this.canViewSourceLawyer) {
      this.searchFields = this.searchFields.filter((f) => f !== 'sourceLawyerName');
    }
    this.columnTemplates = {
      assignedConsultantName: this.consultantCell,
      assignedLawyerName: this.lawyerCell,
      caseDegreeLabel: this.degreeCell,
      status: this.statusCell,
    };
    this.loadFilterOptions();
  }

  readonly pageTitle = computed(() => (this.isPotential ? 'عملاء محتملون' : 'القضايا'));
  readonly pageSubtitle = computed(() => (this.isPotential
    ? 'الطلبات التي لم تُؤكَّد بعد، في انتظار الموافقة أو سداد العربون.'
    : 'تابع جميع القضايا والعملاء المرتبطين بها'));
  readonly addLabel = computed(() => (this.isPotential ? 'إضافة طلب قضية' : 'اضافة قضية'));

  /** Summary cards (Figma 471:51340 / 436:48749); null while the first page loads. */
  readonly metrics = computed(() => {
    const open = this.openCount();
    const closed = this.closedCount();
    const all = open === null || closed === null ? null : open + closed;
    if (this.isPotential) {
      return [
        { label: 'إجمالي القضايا', value: all },
        { label: 'انتظار الموافقة', value: open },
        { label: 'القضايا الاخرى', value: closed },
      ];
    }
    return [
      { label: 'إجمالي القضايا', value: all },
      { label: 'إجمالي المهام', value: this.tasksCount() },
      { label: 'القضايا المنتهية', value: closed },
      { label: 'القضايا الأخرى', value: open },
    ];
  });

  private loadFilterOptions() {
    this.data.get<{ data: { id: string; name: string; nameAr?: string }[] }>('public/lawyers').subscribe((res) =>
      this.lawyers.set((res.data ?? []).map((u) => ({ id: u.id, name: u.nameAr || u.name }))),
    );
    if (!this.isPotential) {
      this.data.get<{ meta: PageMeta }>('tasks', { page: 1, limit: 1 }).subscribe((res) => this.tasksCount.set(res.meta?.total ?? 0));
    }
  }

  /**
   * Runs after every list load/refresh. The summary cards and pending banner are
   * computed server-side over the whole (filtered) set — not just the current page —
   * and delivered in the pagination `meta`. On the first load we chime once if the
   * current user still has pending assignments.
   */
  onCasesMeta(meta: PageMeta | null) {
    if (!meta) return;

    // Degree groups are always counted over open cases, even when the list shows closed ones.
    const degreeCounts: Record<string, number> = meta['degreeCounts'] ?? {};
    this.openCount.set(Object.values(degreeCounts).reduce((sum, n) => sum + n, 0));
    this.closedCount.set(meta['closedCount'] ?? 0);

    const pending: number = meta['pendingCount'] ?? 0;
    this.pendingCount.set(pending);

    if (this.firstLoad) {
      this.firstLoad = false;
      if (pending > 0) this.sound.playChime();
    }
  }

  /** Sets (or, with '', clears) one server-side list filter. */
  setFilter(key: 'caseType' | 'lawyerId', value: string) {
    const next = { ...this.casesFilter() };
    if (value) next[key] = value;
    else delete next[key];
    this.casesFilter.set(next);
  }

  get statusFilter(): string {
    const filter = this.casesFilter();
    return filter['onlyClosed'] ? 'closed' : filter['onlyUnscheduled'] ? 'unscheduled' : '';
  }

  setStatusFilter(value: string) {
    const next = { ...this.casesFilter() };
    delete next['onlyClosed'];
    delete next['onlyUnscheduled'];
    if (value === 'closed') next['onlyClosed'] = 'true';
    if (value === 'unscheduled') next['onlyUnscheduled'] = 'true';
    this.casesFilter.set(next);
  }

  toggleRowMenu(id: string, event: MouseEvent) {
    event.stopPropagation();
    const trigger = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.rowMenuAt.set({ top: trigger.bottom + 4, left: trigger.left });
    this.rowMenu.set(this.rowMenu() === id ? null : id);
  }

  @HostListener('document:click')
  @HostListener('window:scroll')
  @HostListener('window:resize')
  closeRowMenu() {
    this.rowMenu.set(null);
  }

  private degreeLabelFor(value: string): string {
    if (value === 'UNASSIGNED') return ClientCases.UNASSIGNED_DEGREE_LABEL;
    return CASE_DEGREE_OPTIONS.find((o) => o.value === value)?.label ?? '';
  }

  /** Return to the Users page we were filtered from (the banner only shows when
   *  we arrived there via a user badge). */
  goBackToUsers() {
    navigateDashboard(this.router, ['/dashboard/content/users']);
  }

  /** Drop the user/degree filters and reload — but keep the route's fixed
   *  split filter (isRealCustomer) so the list stays on its own view. */
  clearUserFilter() {
    const fixedFilter: { [key: string]: any } = this.route.snapshot.data['fixedFilter'] ?? {};
    this.casesFilter.set({ ...fixedFilter });
    this.filterAssigneeName.set('');
    this.filterDegreeLabel.set('');
    // (onlyClosed is inside casesFilter, cleared by the reset above)
    // Strip the query params from the URL so a refresh/back doesn't re-apply the filter.
    navigateDashboard(this.router, [], { relativeTo: this.route, queryParams: {} });
  }

  onEditCase(item: IDataCase) {
    navigateDashboard(this.router, ['/dashboard/content/client-cases', item.id, 'edit']);
  }

  onCreateSessionReport(item: IDataCase) {
    navigateDashboard(this.router, ['/dashboard/content/session-reports', item.id]);
  }

  onCreateFieldVisitReport(item: IDataCase) {
    navigateDashboard(this.router, ['/dashboard/content/field-visit-reports', item.id]);
  }

  onCreateLawyerFeesContract(item: IDataCase) {
    navigateDashboard(this.router, ['/dashboard/content/lawyer-fees-contract/case', item.id]);
  }

  onManageReminders(item: IDataCase) {
    this.selectedCase.set(item);
    this.visibelReminders.set(true);
  }

  /**
   * Open collections for this case. The dialog resolves the case's fees
   * contracts itself — one opens directly, several offer a pick, none says so.
   */
  onManagePayments(item: IDataCase) {
    this.paymentsCaseId.set(item.id);
    this.visibelPayments.set(true);
  }

  /** The reminders dialog changed the case (e.g. degree saved) — refresh the table. */
  onCaseUpdated() {
    this.crudPage?.refresh();
  }

  /** Potential customers open the quick pop-up (Figma 478:52367); confirmed cases get the full form (386:40790). */
  onAddCase() {
    if (this.isPotential) this.visibelform.set(true);
    else navigateDashboard(this.router, ['/dashboard/content/client-cases/new']);
  }

  onCreated(newCase: IDataCase) {
    this.visibelform.set(false);
    navigateDashboard(this.router, ['/dashboard/content/client-cases', newCase.id, 'edit']);
  }

  acceptAssignment(item: IDataCase, event: Event) {
    event.stopPropagation();
    this.data.patch<{ data: IDataCase }>(`cases/${item.id}/assignment/accept`, {}).subscribe({
      next: () => this.crudPage?.refresh(),
    });
  }

  rejectAssignment(item: IDataCase, event: Event) {
    event.stopPropagation();
    this.rejectTarget.set(item);
    this.visibelReject.set(true);
  }

  onRejectConfirmed(reason: string) {
    const item = this.rejectTarget();
    if (!item || !reason) return;
    this.data.patch<{ data: IDataCase }>(`cases/${item.id}/assignment/reject`, { reason }).subscribe({
      next: () => this.crudPage?.refresh(),
    });
  }
}
