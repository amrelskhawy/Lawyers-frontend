import { prepareReportPrintCover } from '../../../core/utils/report-print';
import { navigateDashboard } from '../../../core/utils/dashboard-navigation';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { Data } from '../../../core/Servies/data';
import { Auth } from '../../../core/Servies/auth';
import { caseStatus, caseTypeLabel, IDataCase } from '../../../core/Models/case.model';
import { ICasePaymentContract, IContractPayment } from '../../../core/Models/financials.model';
import { CaseReportData } from '../case-report-template/case-report-template';
import { formatStoredHijri } from '../../../core/utils/hijri-format';
import { formatDayMonthYear } from '../../../core/utils/date-format';

type Tab = 'data' | 'sessions' | 'visits' | 'payments' | 'follow-ups';

interface SessionReportRow {
  id: string; reportNumber: string | null; courtName: string | null; caseNumber: string | null;
  nextSessionDate: string | null; sentToClientAt: string | null; createdAt: string;
}
interface VisitReportRow {
  id: string; reviewLawyer: string | null; reviewPlace: string | null; caseNumber: string | null;
  reviewDate: string | null; sentToClientAt: string | null; createdAt: string;
}
interface ContractRow extends ICasePaymentContract { payments: Pick<IContractPayment, 'amount' | 'paidAt'>[] }

const PAGE_SIZE = 10;
const PERIODS = [
  { value: '', label: 'كل الفترات' },
  { value: 'month', label: 'هذا الشهر' },
  { value: 'quarter', label: 'آخر 3 أشهر' },
  { value: 'year', label: 'هذه السنة' },
];

/** Case file — Figma "ملف القضية" (422:45090 data, 422:42677 sessions, 422:43767 visits, 738:40297 payments). */
import type { CaseDialogView } from '../reminders-dialog/reminders-dialog';

@Component({
  selector: 'app-case-file',
  standalone: false,
  templateUrl: './case-file.html',
  styleUrl: './case-file.scss',
})
export class CaseFile implements OnInit {
  readonly followUpColumns = [
    { key: 'dashboard_v2_details', value: 'content' },
    { key: 'created_by', value: 'createdByName' },
    { key: 'created_at', value: 'createdAt' },
  ];
  readonly followUpMapper = (row: { content: string; createdBy: { name: string } }) => ({ ...row, createdByName: row.createdBy.name });
  private readonly api = inject(Data);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(Auth);
  readonly canSendCase = ['ADMIN', 'LAWYER', 'CONSULTANT'].includes(this.auth.currentUser()?.role);
  readonly sendingCase = signal(false);
  readonly canReadReports = !['RECEPTIONIST'].includes(this.auth.currentUser()?.role);
  readonly canManagePayments = ['ADMIN', 'MODERATOR'].includes(this.auth.currentUser()?.role);
  readonly canDeleteReports = this.canManagePayments;

  readonly caseId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly loading = signal(true);
  readonly caseData = signal<IDataCase | null>(null);
  readonly tab = signal<Tab>((this.route.snapshot.queryParamMap.get('tab') as Tab) || 'data');

  readonly sessions = signal<SessionReportRow[]>([]);
  readonly visits = signal<VisitReportRow[]>([]);
  readonly contracts = signal<ContractRow[]>([]);
  readonly remindersCount = signal(0);

  /** Phone only: the client form preview takes over the data tab (Figma 989:170280). */
  readonly mobilePreview = signal(false);
  readonly caseDialog = signal<CaseDialogView | null>(null);
  readonly attachmentsCount = signal(0);
  readonly meetingSummaryVisible = signal(false);
  readonly paymentsVisible = signal(false);
  readonly paymentsContractId = signal<string | null>(null);
  readonly confirmDelete = signal<{ kind: 'session' | 'visit'; id: string } | null>(null);
  readonly generating = signal(false);

  // ── Summary ─────────────────────────────────────────────────────────
  readonly caseRef = computed(() => {
    const c = this.caseData();
    return c?.caseNumber || '—';
  });
  readonly typeLabel = computed(() => caseTypeLabel(this.caseData()));
  readonly status = computed(() => caseStatus(this.caseData()));
  readonly lawyer = computed(() => {
    const c = this.caseData();
    return c?.tempLawyerName || c?.preferredLawyerName || c?.preferredLawyer?.name || '—';
  });
  readonly consultant = computed(() => {
    const c = this.caseData();
    return c?.tempConsultantName || c?.consultantName || c?.consultant?.name || '—';
  });
  readonly reportData = computed<CaseReportData | null>(() => {
    const c = this.caseData();
    if (!c) return null;
    return {
      customerEmail: c.customer?.email,
      customerLocation: c.customer?.location,
      customerNationalId: c.customer?.nationalId,
      customerNationality: c.customer?.nationality,
      customerName: c.customer?.fullName, customerPhone: c.customer?.phone, caseType: c.caseType, otherCaseType: c.otherCaseType,
      caseDate: c.caseDate, hijriDate: c.hijriDate, agencyNumber: c.customer?.agencyNumber, wantsSpecificLawyer: c.wantsSpecificLawyer,
      preferredLawyerName: c.preferredLawyerName, sessionReceiverName: c.sessionReceiverName, sessionHijriDate: c.sessionHijriDate,
      hasStructuredNotes: c.hasStructuredNotes, weaknesses: c.weaknesses, strengths: c.strengths, gaps: c.gaps, freeNotes: c.freeNotes,
    };
  });

  // ── Report tabs ─────────────────────────────────────────────────────
  readonly reportSearch = signal('');
  readonly reportStatus = signal('');
  readonly reportPage = signal(1);
  readonly filteredSessions = computed(() => this.filterReports(this.sessions(), r => [r.reportNumber, r.courtName, r.caseNumber]));
  readonly filteredVisits = computed(() => this.filterReports(this.visits(), r => [r.reviewLawyer, r.reviewPlace, r.caseNumber]));

  // ── Payments tab ────────────────────────────────────────────────────
  readonly periods = PERIODS;
  readonly period = signal('');
  readonly contractSearch = signal('');
  readonly contractPage = signal(1);
  readonly contractTotals = computed(() => {
    const total = this.contracts().reduce((s, c) => s + Number(c.totalFees || 0), 0);
    const paid = this.contracts().reduce((s, c) => s + Number(c.paidTotal || 0), 0);
    return { total, paid, remaining: Math.max(0, total - paid), pct: total ? Math.round((paid / total) * 100) : 0 };
  });
  readonly filteredContracts = computed(() => {
    const q = this.contractSearch().trim().toLowerCase();
    return this.contracts().filter(c => !q || (c.contractNumber ?? c.id).toLowerCase().includes(q) || (c.clientName ?? '').toLowerCase().includes(q));
  });
  readonly periodLabel = computed(() => PERIODS.find(p => p.value === this.period())!.label);

  ngOnInit() {
    if ((!this.canReadReports && this.tab() !== 'data') || (!this.canManagePayments && this.tab() === 'payments')) this.tab.set('data');
    const id = this.caseId;
    const list = <T>(path: string) => this.api.get<any>(path).pipe(map(r => (r?.data ?? []) as T[]), catchError(() => of([] as T[])));
    forkJoin({
      caseData: this.api.get<any>(`cases/${id}`).pipe(map(r => r?.data as IDataCase), catchError(() => of(null))),
      sessions: this.canReadReports ? list<SessionReportRow>(`session-reports/by-case/${id}`) : of([]),
      visits: this.canReadReports ? list<VisitReportRow>(`field-visit-reports/by-case/${id}`) : of([]),
      reminders: this.canReadReports ? list<unknown>(`reminders/case/${id}`) : of([]),
    }).subscribe(({ caseData, sessions, visits, reminders }) => {
      this.caseData.set(caseData);
      this.sessions.set(sessions);
      this.visits.set(visits);
      this.remindersCount.set(reminders.length);
      this.loading.set(false);
    });
    this.loadContracts();
    this.loadAttachmentsCount();
  }

  loadContracts() {
    if (!this.canManagePayments) return;
    this.api.get<{ data: ContractRow[] }>(`lawyer-fees-contracts/by-case/${this.caseId}/payments`, { includeHistory: true }).pipe(
      map(r => r?.data ?? []),
      catchError(() => of([] as ContractRow[])),
    ).subscribe(contracts => {
      this.contracts.set(contracts.map(c => ({ ...c, payments: c.payments ?? [] })));
    });
  }

  private reloadReports() {
    this.api.get<any>(`session-reports/by-case/${this.caseId}`).subscribe({ next: r => this.sessions.set(r?.data ?? []) });
    this.api.get<any>(`field-visit-reports/by-case/${this.caseId}`).subscribe({ next: r => this.visits.set(r?.data ?? []) });
  }

  private filterReports<T extends { sentToClientAt: string | null }>(rows: T[], fields: (r: T) => (string | null)[]): T[] {
    const q = this.reportSearch().trim().toLowerCase();
    return rows.filter(r =>
      (!this.reportStatus() || (this.reportStatus() === 'sent') === !!r.sentToClientAt) &&
      (!q || fields(r).some(v => (v ?? '').toLowerCase().includes(q))));
  }

  setTab(tab: Tab) {
    this.tab.set(tab);
    this.reportSearch.set(''); this.reportStatus.set(''); this.reportPage.set(1);
    navigateDashboard(this.router, [], { relativeTo: this.route, queryParams: { tab: tab === 'data' ? null : tab }, replaceUrl: true });
  }

  page<T>(rows: T[], page: number) { return rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE); }
  pageCount(total: number) { return Math.max(1, Math.ceil(total / PAGE_SIZE)); }
  rangeStart(total: number, page: number) { return total ? (page - 1) * PAGE_SIZE + 1 : 0; }
  rangeEnd(total: number, page: number) { return Math.min(total, page * PAGE_SIZE); }

  // ── Formatting ──────────────────────────────────────────────────────
  readonly storedHijri = formatStoredHijri;
  date(value: string | Date | null | undefined) { return formatDayMonthYear(value) ?? '—'; }
  dateTime(value: string | null | undefined) {
    if (!value) return '—';
    const d = new Date(value);
    const h = d.getHours() % 12 || 12;
    return `${this.date(value)} · ${h}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() >= 12 ? 'م' : 'ص'}`;
  }
  money(n: number | string | null | undefined) { return Number(n || 0).toLocaleString('en-US'); }
  pct(c: ContractRow) { return c.totalFees ? Math.round((Number(c.paidTotal) / Number(c.totalFees)) * 100) : 0; }
  yesNo(v: boolean | null | undefined) { return v ? 'نعم' : 'لا'; }
  reportStatusLabel(r: { sentToClientAt: string | null }) { return r.sentToClientAt ? 'مرسل' : 'مسودة'; }

  /** Sum of a contract's payments inside the selected period. */
  paidInPeriod(c: ContractRow) {
    const from = this.periodStart();
    return c.payments.filter(p => !from || new Date(p.paidAt) >= from).reduce((s, p) => s + Number(p.amount || 0), 0);
  }
  private periodStart(): Date | null {
    const now = new Date();
    switch (this.period()) {
      case 'month': return new Date(now.getFullYear(), now.getMonth(), 1);
      case 'quarter': return new Date(now.getFullYear(), now.getMonth() - 2, 1);
      case 'year': return new Date(now.getFullYear(), 0, 1);
      default: return null;
    }
  }

  // ── Actions ─────────────────────────────────────────────────────────
  editCase() { navigateDashboard(this.router, ['/dashboard/content/client-cases', this.caseId, 'edit']); }
  newFollowUp() { navigateDashboard(this.router, ['/dashboard/content/follow-up-report', this.caseId]); }
  openFollowUp(id: string) { navigateDashboard(this.router, ['/dashboard/content/follow-up-report', this.caseId, id]); }
  canEditFollowUp(row: { createdById: string }) { return this.canManagePayments || row.createdById === this.auth.currentUser()?.id; }
  feeContract() { navigateDashboard(this.router, ['/dashboard/content/lawyer-fees-contract/case', this.caseId]); }
  newSession() { navigateDashboard(this.router, ['/dashboard/content/session-report', this.caseId]); }
  openSession(r: SessionReportRow) { navigateDashboard(this.router, ['/dashboard/content/session-report', this.caseId, r.id]); }
  newVisit() { navigateDashboard(this.router, ['/dashboard/content/field-visit-report', this.caseId]); }
  openVisit(r: VisitReportRow) { navigateDashboard(this.router, ['/dashboard/content/field-visit-report', this.caseId, r.id]); }
  openPayments(contractId: string | null) { this.paymentsContractId.set(contractId); this.paymentsVisible.set(true); }
  onPaymentsClosed(visible: boolean) { this.paymentsVisible.set(visible); if (!visible) this.loadContracts(); }
  /** A new court date also schedules reminders, so their count is read again. */
  onSessionsChanged(updated: IDataCase) {
    this.caseData.update((current) => (current ? { ...current, ...updated } : updated));
    this.onRemindersUpdated();
  }

  /** Sends the case report to the client over WhatsApp. */
  sendCase() {
    this.sendingCase.set(true);
    this.api.post(`cases/${this.caseId}/send-to-client`, {}).subscribe({
      next: () => this.sendingCase.set(false),
      error: () => this.sendingCase.set(false),
    });
  }

  closeCaseDialog() {
    this.caseDialog.set(null);
    this.onRemindersUpdated();
    this.loadAttachmentsCount();
  }

  private loadAttachmentsCount() {
    if (!this.canReadReports) return;
    this.api.get<{ data: unknown[] }>(`attachments/case/${this.caseId}`).subscribe({ next: r => this.attachmentsCount.set((r?.data ?? []).length) });
  }

  onRemindersUpdated() {
    this.api.get<any>(`reminders/case/${this.caseId}`).subscribe({ next: r => this.remindersCount.set((r?.data ?? []).length) });
  }

  downloadPdf() {
    this.generating.set(true);
    this.api.post<{ data: IDataCase }>(`cases/${this.caseId}/generate-pdf`, {}).subscribe({
      next: res => {
        this.caseData.set(res.data);
        this.generating.set(false);
        if (res.data.reportUrl) window.open(res.data.reportUrl, '_blank');
      },
      error: () => this.generating.set(false),
    });
  }

  /** Prints just the document preview (see the print styles in case-file.scss). */
  print() {
    this.printWithBodyClass('printing-case-file', '.preview-doc');
  }

  /** Prints the blank meeting-summary letterhead, preceded by the print cover. */
  printMeetingSummary() {
    this.printWithBodyClass('printing-meeting-summary', '.meeting-doc');
  }

  /** The body class tells the print styles which block to show; it is removed after printing. */
  private async printWithBodyClass(bodyClass: string, documentSelector: string) {
    await prepareReportPrintCover(documentSelector);
    document.body.classList.add(bodyClass);
    window.addEventListener('afterprint', () => document.body.classList.remove(bodyClass), { once: true });
    window.print();
  }

  askDelete(kind: 'session' | 'visit', id: string) { this.confirmDelete.set({ kind, id }); }
  onDeleteConfirmed(status: string) {
    const target = this.confirmDelete();
    this.confirmDelete.set(null);
    if (status !== 'delete' || !target) return;
    const path = target.kind === 'session' ? 'session-reports' : 'field-visit-reports';
    this.api.delete(`${path}/${target.id}`).subscribe(() => this.reloadReports());
  }
}
