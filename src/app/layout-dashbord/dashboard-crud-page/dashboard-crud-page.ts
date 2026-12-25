import {
  Component,
  computed,
  EventEmitter,
  DestroyRef,
  inject,
  Input,
  OnChanges,
  OnInit,
  Output,
  signal,
  SimpleChanges,
  TemplateRef,
} from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, skip } from 'rxjs/operators';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Data } from '../../core/Servies/data';
import { Content } from '../content/content';

/** Pagination metadata returned by paginated list endpoints. */
export interface PageMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  // Endpoints may attach extra summary data (e.g. cases degreeCounts).
  [key: string]: any;
}

interface DashboardListResponse {
  data?: any[];
  meta?: PageMeta;
}

const SORT_FIELD_ALIASES: Record<string, string> = {
  displayName: 'nameAr', roleLabel: 'role', statusLabel: 'status', priorityLabel: 'priority',
  dueDateLabel: 'dueDate', contractNumberDisplay: 'contractNumber', clientNameDisplay: 'clientName',
  contractDateFormatted: 'contractDate', totalFeesFormatted: 'totalFees', createdAtFormatted: 'createdAt',
};

@Component({
  selector: 'app-dashboard-crud-page',
  standalone: false,
  templateUrl: './dashboard-crud-page.html',
  styleUrl: './dashboard-crud-page.scss',
})
export class DashboardCrudPage implements OnInit, OnChanges {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  @Input() endpoint!: string;
  @Input() deleteEndpoint!: string;
  @Input() bulkDeleteEndpoint?: string;
  @Input() columns!: { key: string; value: string; frozen?: boolean }[];
  @Input() searchFields!: string[];
  @Input() selectable = false;
  @Input() page: string = '';
  @Input() dataMapper?: (item: any, index: number) => any;
  @Input() actionsTemplate!: TemplateRef<any>;
  @Input() columnTemplates: { [columnValue: string]: TemplateRef<any> } = {};
  @Input() showHeader = true;
  @Input() showBackButton = true;
  @Input() showAddButton = true;
  @Input() showBroadcastButton = false;
  @Input() broadcastLabel = 'dashboard_v2_send_message';
  /** Page heading; defaults to the dashboard shell's title for the current route. */
  @Input() pageTitle?: string;
  @Input() pageSubtitle?: string;
  @Input() addLabel = 'add';
  @Input() searchPlaceholder = 'ابحث…';
  /** Default rows per page. */
  @Input() pageSize = 10;
  /** Extra query params (server-side filters) merged into every request. */
  @Input() extraParams: { [key: string]: any } = {};

  @Output() addNew = new EventEmitter<void>();
  @Output() broadcast = new EventEmitter<void>();
  /** The phone filter sheet's reset button. */
  @Output() filtersCleared = new EventEmitter<void>();
  /** Emits the freshly loaded (and mapped) rows after every load/refresh. */
  @Output() loaded = new EventEmitter<any[]>();
  /** Emits the pagination metadata (incl. any endpoint extras) after each load. */
  @Output() metaLoaded = new EventEmitter<PageMeta | null>();
  @Input() emptyTemplate: TemplateRef<unknown> | null = null;
  @Input() mobileTemplate: TemplateRef<any> | null = null;
  readonly failed = signal(false);
  private request?: Subscription;
  private sortField = '';
  private sortOrder = -1;

  data = signal<any[]>([]);
  originalData: any[] = [];
  dataStatus = signal<string>('loading');
  selectedItems = signal<any[]>([]);
  visibelConfirme = signal<boolean>(false);
  visibelConfirmeBulk = signal<boolean>(false);

  // ── Pagination state ───────────────────────────────────────────────────
  pageIndex = signal<number>(1); // 1-based
  rows = signal<number>(10);
  total = signal<number>(0);
  readonly rowsPerPageOptions = [10, 25, 50];
  /** True once an endpoint responds with `meta` (server-side paging). */
  private serverMode: boolean | null = null;
  private searchValue = '';
  private search$ = new Subject<string>();

  private deleteTarget: any = null;
  private readonly shell = inject(Content, { optional: true });
  readonly searchText = signal('');

  title(): string {
    return this.pageTitle ?? this.shell?.pageTitle() ?? '';
  }
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.rows())));
  readonly rangeStart = computed(() => (this.total() === 0 ? 0 : (this.pageIndex() - 1) * this.rows() + 1));
  readonly rangeEnd = computed(() => Math.min(this.total(), this.pageIndex() * this.rows()));
  /** Page buttons: first, last, and a window around the current page; null marks a gap. */
  readonly pageNumbers = computed<(number | null)[]>(() => {
    const count = this.pageCount(), current = this.pageIndex();
    const pages: (number | null)[] = [];
    for (let p = 1; p <= count; p++) {
      if (p === 1 || p === count || Math.abs(p - current) <= 1) pages.push(p);
      else if (pages[pages.length - 1] !== null) pages.push(null);
    }
    return pages;
  });

  constructor(private dataService: Data) {}

  ngOnInit() {
    this.searchValue = this.route.snapshot.queryParamMap.get('search') ?? '';
    this.searchText.set(this.searchValue);
    this.rows.set(this.pageSize);
    this.search$.pipe(debounceTime(400), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((q) => {
      if (q === this.searchValue) return;
      this.searchValue = q;
      this.pageIndex.set(1);
      if (this.serverMode === false) this.applyClientView();
      else this.fetch();
    });
    this.route.queryParamMap.pipe(skip(1), takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.onSearch(params.get('search') ?? '');
    });
    this.fetch();
  }

  ngOnChanges(changes: SimpleChanges) {
    // A parent changing the server-side filters reloads from page 1.
    if (changes['extraParams'] && !changes['extraParams'].firstChange) {
      this.pageIndex.set(1);
      this.fetch();
    }
  }

  refresh() {
    this.fetch();
  }

  /** Public reload (kept for callers that refresh after create/edit). */
  loadData() {
    this.fetch();
  }

  /** Filters currently applied to the complete server-side result set. */
  getActiveFilters(): { [key: string]: any } {
    return {
      ...this.extraParams,
      ...(this.searchValue ? { search: this.searchValue } : {}),
    };
  }

  deleteHandler = (item: any) => {
    this.deleteTarget = item;
    this.visibelConfirme.set(true);
  };

  // ── Loading ────────────────────────────────────────────────────────────
  /** Fetch a page from the server (used in server mode and on first load). */
  private fetch() {
    this.request?.unsubscribe();
    this.failed.set(false);
    this.dataStatus.set('loading');
    this.request = this.dataService.get<DashboardListResponse>(this.endpoint, this.listQuery(), { background: true }).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: response => this.applyListResponse(response),
      error: () => this.clearFailedPage(),
    });
  }

  private listQuery(): Record<string, any> {
    const query: Record<string, any> = { page: this.pageIndex(), limit: this.rows() };
    if (this.searchValue) query['search'] = this.searchValue;
    if (this.sortField) {
      query['sortBy'] = SORT_FIELD_ALIASES[this.sortField] ?? this.sortField;
      query['sortOrder'] = this.sortOrder === 1 ? 'asc' : 'desc';
    }
    return { ...query, ...this.extraParams };
  }

  private applyListResponse(response: DashboardListResponse) {
    const mapper = this.dataMapper || ((row: any, index: number) => ({ ...row, index: index + 1 }));
    const mappedRows = (response?.data ?? []).map(mapper);
    if (!response?.meta) {
      this.serverMode = false;
      this.originalData = mappedRows;
      this.applyClientView();
      this.metaLoaded.emit(null);
      return;
    }
    this.serverMode = true;
    this.total.set(response.meta.total ?? mappedRows.length);
    if (response.meta.limit) this.rows.set(response.meta.limit);
    if (response.meta.page) this.pageIndex.set(response.meta.page);
    this.setRows(mappedRows, this.indexOffset());
    this.metaLoaded.emit(response.meta);
  }

  private clearFailedPage() {
    this.failed.set(true);
    this.setRows([], 0);
    this.total.set(0);
    this.metaLoaded.emit(null);
  }

  /** Client-side search + slice over the full list (legacy endpoints only). */
  private applyClientView() {
    const q = this.searchValue.toLowerCase();
    const filtered = q
      ? this.originalData.filter((item: any) =>
          this.searchFields?.some((field) => {
            const val = item[field];
            return val && val.toString().toLowerCase().includes(q);
          }),
        )
      : [...this.originalData];

    if (this.sortField) filtered.sort((a, b) => {
      const left = a[this.sortField], right = b[this.sortField];
      if (left == null) return right == null ? 0 : 1;
      if (right == null) return -1;
      return (typeof left === 'number' && typeof right === 'number'
        ? left - right : String(left).localeCompare(String(right), undefined, { numeric: true })) * this.sortOrder;
    });

    this.total.set(filtered.length);
    const start = (this.pageIndex() - 1) * this.rows();
    this.setRows(filtered.slice(start, start + this.rows()), start);
  }

  /** Row-number offset that continues across pages. */
  private indexOffset(): number {
    return (this.pageIndex() - 1) * this.rows();
  }

  private setRows(rows: any[], indexStart: number) {
    const numbered = rows.map((r, i) => ({ ...r, index: indexStart + i + 1 }));
    this.data.set(numbered);
    this.originalData = this.serverMode === false ? this.originalData : numbered;
    this.dataStatus.set(numbered.length === 0 ? 'no-data' : 'has-data');
    this.loaded.emit(numbered);
  }

  // ── Events ─────────────────────────────────────────────────────────────
  onSearch(query: string) {
    this.searchText.set(query ?? '');
    this.search$.next((query ?? '').trim());
  }

  onSort(event: { field: string; order: number }) {
    if (event.field === 'index' || (event.field === this.sortField && event.order === this.sortOrder)) return;
    this.sortField = event.field; this.sortOrder = event.order; this.pageIndex.set(1);
    if (this.serverMode === false) this.applyClientView(); else this.fetch();
  }

  goTo(page: number) {
    if (page < 1 || page > this.pageCount() || page === this.pageIndex()) return;
    this.onPageChange({ page: page - 1 });
  }

  changeRows(rows: number) {
    this.rows.set(rows);
    this.pageIndex.set(1);
    if (this.serverMode === false) this.applyClientView();
    else this.fetch();
  }

  onPageChange(event: { first?: number; rows?: number; page?: number }) {
    this.pageIndex.set((event.page ?? 0) + 1);
    this.rows.set(event.rows ?? this.rows());
    if (this.serverMode === false) this.applyClientView();
    else this.fetch();
  }

  onHandelStatusConfirmation(event: string) {
    this.visibelConfirme.set(false);
    if (event === 'delete') {
      this.dataService
        .delete(`${this.deleteEndpoint}/${this.deleteTarget?.id}`)
        .subscribe(() => this.fetch());
    }
  }

  onSelectionChange(items: any[]) {
    this.selectedItems.set(items);
  }

  onBulkDelete() {
    if (this.selectedItems().length === 0) return;
    this.visibelConfirmeBulk.set(true);
  }

  onHandelBulkDeleteConfirmation(event: string) {
    this.visibelConfirmeBulk.set(false);
    if (event === 'delete' && this.bulkDeleteEndpoint) {
      const ids = this.selectedItems().map((item: any) => item.id);
      this.dataService.deleteMany(this.bulkDeleteEndpoint, ids).subscribe(() => this.fetch());
    }
  }
}
