import { Component, OnInit, signal, ViewChild } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { IDataServies } from '../../core/Models/servies.model';
import { IServiceCategory } from '../../core/Models/service-category.model';
import { DashboardCrudPage } from '../dashboard-crud-page/dashboard-crud-page';
import { IColumn } from '../types/shared';
import { Data } from '../../core/Servies/data';
import { Core } from '../../core/Servies/core';
import { Seo } from '../../core/Servies/seo';
import { shareLink } from '../../core/utils/share-link';

@Component({
  selector: 'app-add-servies',
  standalone: false,
  templateUrl: './add-servies.html',
  styleUrl: './add-servies.scss',
})
export class AddServies implements OnInit {
  @ViewChild(DashboardCrudPage) crudPage!: DashboardCrudPage;

  constructor(
    private translate: TranslateService,
    private data: Data,
    private core: Core,
    private seo: Seo,
  ) { }

  columns: IColumn[] = [];
  searchFields = [
    'name_ar',
    'name_en',
    'description_ar',
    'description_en',
    'priceFormatted',
  ];
  readonly categories = signal<IServiceCategory[]>([]);
  readonly filters = signal<{ categoryId?: string; isInstallmentPlans?: string }>({});
  setCategory(categoryId: string) { this.setFilter('categoryId', categoryId); }
  setInstallmentPlan(value: string) { this.setFilter('isInstallmentPlans', value); }
  private setFilter(key: 'categoryId' | 'isInstallmentPlans', value: string) {
    this.filters.update(filters => {
      const next = { ...filters };
      if (value) next[key] = value; else delete next[key];
      return next;
    });
  }
  onAdd() { this.objdata.set(null); this.visibelform.set(true); }
  objdata = signal<IDataServies | null>(null);
  visibelform = signal<boolean>(false);
  visibelAllData = signal<boolean>(false);

  /** Populated once from the fixed category list; keyed by categoryId. */
  private categoryById = new Map<string, IServiceCategory>();

  dataMapper = (item: any, index: number) => ({
    ...item,
    index: index + 1,
    priceFormatted: item.price + ' ﷼',
    isInstallmentPlansFormatted: item.isInstallmentPlans ? '✓' : '—',
    categoryName: item.categoryId
      ? (this.categoryById.get(item.categoryId)?.name_ar ?? '—')
      : this.translate.instant('service_category_none'),
  });

  ngOnInit() {
    this.columns = [
      { key: this.translate.instant('name_ar'), value: 'name_ar', frozen: true },
      { key: this.translate.instant('description_ar'), value: 'description_ar' },
      { key: this.translate.instant('description_en'), value: 'description_en' },
      { key: 'created_At', value: 'createdAt' },
      { key: this.translate.instant('price'), value: 'priceFormatted' },
      { key: this.translate.instant('is_installment_plans_label'), value: 'isInstallmentPlansFormatted' },
      { key: this.translate.instant('service_category'), value: 'categoryName' },
    ];

    // Static, fixed list — fetched once so the table can show each row's
    // category name instead of the raw enum id.
    this.data.get<any>('public/service-categories').subscribe((res) => {
      const list: IServiceCategory[] = res?.data ?? [];
      this.categories.set(list);
      this.categoryById = new Map(list.map((c) => [c.id, c]));
      this.crudPage?.loadData();
    });
  }

  onEditData(item: IDataServies) {
    this.visibelform.set(true);
    this.objdata.set(item);
  }

  onViewData(item: IDataServies) {
    this.objdata.set(item);
    this.visibelAllData.set(true);
  }

  /** Same booking link the landing "Book now" card opens, with this service preselected. */
  async onShare(item: IDataServies) {
    const url = this.seo.url(`booking?serviceId=${encodeURIComponent(item.id)}`);
    if ((await shareLink(url, item.name_ar)) === 'copied') {
      this.core._Sussess.next(this.translate.instant('link_copied'));
    }
  }

  onHandelRespnseProccing() {
    this.visibelform.set(false);
    this.objdata.set(null);
    this.crudPage.loadData();
  }

  ResetForm() {
    this.objdata.set(null);
  }
}
