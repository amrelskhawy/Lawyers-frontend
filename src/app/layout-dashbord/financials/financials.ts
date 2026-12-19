import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { Data } from '../../core/Servies/data';
import { Auth } from '../../core/Servies/auth';
import {
  FinancialsScope,
  FinancialsTab,
  IFinancialsLawyerTotals,
  IFinancialsRow,
  IFinancialsSummary,
} from '../../core/Models/financials.model';
import { IConsultingSummary } from '../../core/Models/consulting.model';
import { CASE_TYPE_OPTIONS } from '../../core/Models/case.model';

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** Roles the backend narrows to their own sourced clients — everyone except ADMIN/MODERATOR. */
const SELF_SCOPED_ROLES = ['RECEPTIONIST', 'LAWYER', 'CONSULTANT'];

/**
 * Money view over the lawyer fees contracts, split by where the client came
 * from: company clients vs. clients a lawyer brought in. Two independent
 * period filters are offered — one on the contract date, one on the payment
 * date — so e.g. "signed in July, collected in September" is expressible.
 */
@Component({
  selector: 'app-financials',
  standalone: false,
  templateUrl: './financials.html',
  styleUrl: './financials.scss',
})
export class Financials implements OnInit {
  private readonly auth = inject(Auth);

  constructor(private data: Data) {}

  readonly months = MONTHS;
  readonly openPeriodFilter = signal<'payment' | 'contract' | null>(null);

  togglePeriodFilter(filter: 'payment' | 'contract') {
    this.openPeriodFilter.set(this.openPeriodFilter() === filter ? null : filter);
  }

  @HostListener('document:click', ['$event'])
  onOutsidePeriodClick(event: MouseEvent) {
    if (!(event.target instanceof Element) || !event.target.closest('.period-filter')) {
      this.openPeriodFilter.set(null);
    }
  }

  @HostListener('document:keydown.escape')
  closePeriodFilter() { this.openPeriodFilter.set(null); }


  /**
   * A self-scoped role (anyone but ADMIN/MODERATOR) only ever sees the clients
   * they personally sourced — the backend forces that from the token. The scope
   * tabs, the lawyer picker and the collections dialog would all be inert (or
   * 403) for them, so they are dropped from the page rather than shown disabled.
   */
  readonly selfScoped = SELF_SCOPED_ROLES.includes(this.auth.currentUser()?.role);

  scope = signal<FinancialsScope>(this.selfScoped ? 'LAWYER' : 'COMPANY');
  /** Which tab is shown — the two report scopes, or the Consulting CRUD tab (admin/moderator only). */
  activeTab = signal<FinancialsTab>(this.scope());
  /** null = the whole year; null year = no filter on that axis at all. */
  contractMonth = signal<number | null>(null);
  contractYear = signal<number | null>(null);
  paymentMonth = signal<number | null>(null);
  paymentYear = signal<number | null>(null);
  /** Phone only: the period filters open as a bottom sheet. */
  filterSheetOpen = signal<boolean>(false);
  /** null = every lawyer in the lawyer scope. */
  sourceLawyerId = signal<string | null>(null);
  search = signal<string>('');

  contractYears = signal<number[]>([]);
  paymentYears = signal<number[]>([]);
  summary = signal<IFinancialsSummary | null>(null);
  /**
   * Per-lawyer totals for the chip row. Held separately from `summary` because
   * `summary` is narrowed to the selected lawyer — reusing it would make every
   * other chip disappear as soon as one was picked.
   */
  lawyerTotals = signal<IFinancialsLawyerTotals[]>([]);
  rows = signal<IFinancialsRow[]>([]);
  loading = signal<boolean>(false);
  readonly failed = signal(false);

  page = signal<number>(1);
  totalRows = signal<number>(0);
  limit = 10;
  readonly consultingSummary = signal<IConsultingSummary | null>(null);
  readonly scopeCounts = signal<{ COMPANY: number | null; LAWYER: number | null }>({ COMPANY: null, LAWYER: null });
  rangeEnd() { return Math.min(this.page() * this.limit, this.totalRows()); }
  setPageSize(size: number) { this.limit = size; this.page.set(1); this.reload(); }

  readonly paymentPickerVisible = signal(false);
  readonly directPaymentVisible = signal(false);
  readonly directPaymentId = signal<string | null>(null);
  openPaymentEntry() { if (this.rows().length === 1) this.choosePaymentContract(this.rows()[0].id); else this.paymentPickerVisible.set(true); }
  choosePaymentContract(id:string) { this.directPaymentId.set(id); this.paymentPickerVisible.set(false); this.directPaymentVisible.set(true); }
  paymentsVisible = signal<boolean>(false);
  activeContractId = signal<string | null>(null);

  currency = computed(() => this.rows()[0]?.currency ?? 'SAR');

  /** Share of the period's contract value already collected, for the header bar. */
  collectedRatio = computed(() => {
    const s = this.summary();
    if (!s || s.contractsTotal <= 0) return 0;
    return Math.min(100, (s.paidTotal / s.contractsTotal) * 100);
  });

  /** Naming who sourced a contract is noise when every row is the viewer's own. */
  showSourceLawyer = computed(() => this.scope() === 'LAWYER' && !this.selfScoped);

  /** Eight fixed columns, plus the source-lawyer and actions ones when shown. */
  tableColumns = computed(
    () => 8 + (this.showSourceLawyer() ? 1 : 0) + (this.selfScoped ? 0 : 1),
  );

  ngOnInit() {
    this.loadYears();
    if (!this.selfScoped) {
      this.data.get<{ data: IConsultingSummary }>('consulting/summary').subscribe({ next: res => this.consultingSummary.set(res.data), error: () => this.consultingSummary.set(null) });
    }
  }

  /** Defaults the payment-year filter to the newest year that collected money, then loads. */
  private loadYears() {
    this.data
      .get<{ data: { contractYears: number[]; paymentYears: number[] } }>('financials/years')
      .subscribe({
        next: (res) => {
          const contractList = res.data?.contractYears ?? [];
          const paymentList = res.data?.paymentYears ?? [];
          this.contractYears.set(contractList);
          this.paymentYears.set(paymentList);
          if (this.paymentYear() === null && paymentList.length) {
            this.paymentYear.set(paymentList[0]);
          }
          this.reload();
        },
        error: () => this.reload(),
      });
  }

  private params(): Record<string, unknown> {
    return {
      scope: this.scope(),
      sourceLawyerId: this.sourceLawyerId() ?? undefined,
      contractYear: this.contractYear() ?? undefined,
      contractMonth: this.contractMonth() ?? undefined,
      paymentYear: this.paymentYear() ?? undefined,
      paymentMonth: this.paymentMonth() ?? undefined,
      search: this.search() || undefined,
    };
  }

  reload() {
    this.loading.set(true);
    this.failed.set(false);
    this.rows.set([]);
    this.summary.set(null);
    const params = this.params();
    const scope = this.scope();
    if (!this.selfScoped) {
      const otherScope = scope === 'COMPANY' ? 'LAWYER' : 'COMPANY';
      this.data.get<{ data: IFinancialsSummary }>('financials/summary', { ...params, scope: otherScope, sourceLawyerId: undefined }).subscribe({ next: res => this.scopeCounts.update(counts => ({ ...counts, [otherScope]: res.data.contractsCount })), error: () => {} });
    }

    this.data.get<{ data: IFinancialsSummary }>('financials/summary', params).subscribe({
      next: (res) => {
        this.summary.set(res.data);
        this.scopeCounts.update(counts => ({ ...counts, [scope]: res.data.contractsCount }));
        // Chips come from the unnarrowed call below; only adopt these when
        // no lawyer is selected, so a single request covers the common case.
        if (this.scope() === 'LAWYER' && !this.selfScoped && !this.sourceLawyerId()) {
          this.lawyerTotals.set(res.data.byLawyer ?? []);
        }
      },
      error: () => this.summary.set(null),
    });

    if (this.scope() === 'LAWYER' && this.sourceLawyerId()) {
      this.data
        .get<{ data: IFinancialsSummary }>('financials/summary', {
          ...params,
          sourceLawyerId: undefined,
        })
        .subscribe({ next: (res) => this.lawyerTotals.set(res.data.byLawyer ?? []) });
    }

    this.data
      .get<{ data: IFinancialsRow[]; meta: { total: number } | null }>('financials/contracts', {
        ...params,
        page: this.page(),
        limit: this.limit,
      })
      .subscribe({
        next: (res) => {
          this.rows.set(res.data ?? []);
          this.totalRows.set(res.meta?.total ?? (res.data ?? []).length);
          this.loading.set(false);
        },
        error: () => {
          this.rows.set([]);
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  /** Any filter change resets paging — page 3 of the old filter is meaningless. */
  private refilter() {
    this.page.set(1);
    this.reload();
  }

  setScope(scope: FinancialsScope) {
    this.activeTab.set(scope);
    if (this.scope() === scope) return;
    this.scope.set(scope);
    this.sourceLawyerId.set(null);
    this.refilter();
  }

  setConsultingTab() {
    this.activeTab.set('CONSULTING');
  }

  setLawyer(lawyerId: string | null) {
    this.sourceLawyerId.set(lawyerId);
    this.refilter();
  }

  setContractYear(year: number | null) {
    this.contractYear.set(year);
    if (year === null) this.contractMonth.set(null);
    this.refilter();
  }

  setContractMonth(month: number | null) {
    this.contractMonth.set(this.contractMonth() === month ? null : month);
    this.refilter();
  }

  setPaymentYear(year: number | null) {
    this.paymentYear.set(year);
    if (year === null) this.paymentMonth.set(null);
    this.refilter();
  }

  setPaymentMonth(month: number | null) {
    this.paymentMonth.set(this.paymentMonth() === month ? null : month);
    this.refilter();
  }

  resetPeriodFilters() {
    this.contractYear.set(null);
    this.contractMonth.set(null);
    this.paymentYear.set(null);
    this.paymentMonth.set(null);
    this.refilter();
  }

  onSearch(value: string) {
    this.search.set(value.trim());
    this.refilter();
  }

  goToPage(page: number) {
    const totalPages = Math.max(1, Math.ceil(this.totalRows() / this.limit));
    const next = Math.min(Math.max(1, page), totalPages);
    if (next === this.page()) return;
    this.page.set(next);
    this.reload();
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalRows() / this.limit));
  }

  openPayments(row: IFinancialsRow) {
    this.activeContractId.set(row.id);
    this.paymentsVisible.set(true);
  }

  onPaymentsChanged() {
    this.reload();
  }

  caseTypeLabel(row: IFinancialsRow): string {
    if (!row.caseType) return '—';
    return CASE_TYPE_OPTIONS.find((o) => o.value === row.caseType)?.label ?? row.caseType;
  }
}
