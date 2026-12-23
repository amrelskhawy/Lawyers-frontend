import { Component, inject, OnInit, signal, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { DashboardCrudPage } from '../dashboard-crud-page/dashboard-crud-page';
import { IColumn } from '../types/shared';
import { Data } from '../../core/Servies/data';
import { ArticleCategory, ArticleStatus, IArticle } from '../../core/Models/article.model';

/**
 * Articles list — also serves the News page, scoped by the route's `category`. The endpoint is already gated to ADMIN/MODERATOR server-side,
 * so every row here is editable by whoever can reach the page.
 */
@Component({
  selector: 'app-articles',
  host: { '[class.news-list]': "category === 'NEWS'" },
  standalone: false,
  templateUrl: './articles.html',
  styleUrl: './articles.scss',
})
export class Articles implements OnInit {
  @ViewChild(DashboardCrudPage) crudPage!: DashboardCrudPage;

  columns: IColumn[] = [];
  searchFields = ['title', 'excerpt', 'statusLabel', 'createdByName'];
  visibelform = signal<boolean>(false);
  visibelShow = signal<boolean>(false);
  selectedArticle = signal<IArticle | null>(null);

  /** Set per route: `articles` manages ARTICLE, `news` manages NEWS. */
  readonly category: ArticleCategory = inject(ActivatedRoute).snapshot.data['category'] ?? 'ARTICLE';

  /** Server-side category + status filter handed to the crud page. */
  extraParams = signal<{ [key: string]: any }>({ category: this.category });
  activeScope = signal<'all' | ArticleStatus>('all');
  /** Tab totals, read from each list's `meta.total` so they track the current category. */
  scopeCounts = signal<Partial<Record<'all' | ArticleStatus, number>>>({});

  constructor(
    private translate: TranslateService,
    private Data: Data,
  ) {}

  ngOnInit() {
    this.columns = [
      { key: this.translate.instant('article_title'), value: 'title', frozen: true },
      { key: this.translate.instant('article_excerpt'), value: 'excerpt', sortable: false },
      { key: 'dashboard_v2_created_on', value: 'createdAt' },
      { key: this.translate.instant('article_status'), value: 'statusLabel' },
    ];
  }

  dataMapper = (item: IArticle, index: number) => ({
    ...item,
    index: index + 1,
    // Kept for client-side search only — the cell renders its own template.
    statusLabel: this.translate.instant(`article_status_${item.status}`),
    createdByName: item.createdBy?.name ?? '',
    isPublished: item.status === 'PUBLISHED',
  });

  readonly createdFrom = signal('');
  readonly createdTo = signal('');

  setScope(scope: 'all' | ArticleStatus) {
    this.activeScope.set(scope);
    this.applyFilters();
  }

  setCreatedFrom(value: string) {
    this.createdFrom.set(value);
    this.applyFilters();
  }

  setCreatedTo(value: string) {
    this.createdTo.set(value);
    this.applyFilters();
  }

  clearDates() {
    this.createdFrom.set('');
    this.createdTo.set('');
    this.applyFilters();
  }

  private applyFilters() {
    this.extraParams.set({ category: this.category, ...this.statusParam(this.activeScope()), ...this.dateParams() });
  }

  private statusParam(scope: 'all' | ArticleStatus): { status?: ArticleStatus } {
    return scope === 'all' ? {} : { status: scope };
  }

  private dateParams() {
    return {
      ...(this.createdFrom() ? { createdFrom: this.createdFrom() } : {}),
      ...(this.createdTo() ? { createdTo: this.createdTo() } : {}),
    };
  }

  /** Refresh the tab totals; the crud page calls this after every list load. */
  refreshScopeCounts() {
    const scopes: ('all' | ArticleStatus)[] = ['all', 'PUBLISHED', 'DRAFT'];
    for (const scope of scopes) {
      this.Data.get<{ meta: { total: number } }>('articles', {
        category: this.category,
        limit: 1,
        ...this.statusParam(scope),
        ...this.dateParams(),
      }).subscribe((res) =>
        this.scopeCounts.update((counts) => ({ ...counts, [scope]: res.meta.total })),
      );
    }
  }

  onAdd() {
    this.selectedArticle.set(null);
    this.visibelform.set(true);
  }

  onEdit(item: IArticle) {
    this.selectedArticle.set(item);
    this.visibelform.set(true);
  }

  onView(item: IArticle) {
    this.selectedArticle.set(item);
    this.visibelShow.set(true);
  }

  /** Publish / unpublish straight from the row, without opening the editor. */
  onToggleStatus(item: IArticle) {
    this.Data.patch(`articles/${item.id}/toggle-status`, {}).subscribe(() =>
      this.crudPage.loadData(),
    );
  }

  HandelResponseSuccess() {
    this.crudPage.loadData();
    this.visibelform.set(false);
  }
}
