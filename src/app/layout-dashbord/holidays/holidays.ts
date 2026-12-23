import { Content } from '../content/content';
import { Component, computed, inject, OnInit, signal, ViewChild } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { DashboardCrudPage } from '../dashboard-crud-page/dashboard-crud-page';
import { HolidayEntry } from './form-holdays/form-holdays';
import { IColumn } from '../types/shared';

@Component({
  selector: 'app-holidays',
  standalone: false,
  templateUrl: './holidays.html',
  styleUrl: './holidays.scss',
})
export class Holidays implements OnInit {
  readonly preview = inject(Content).preview;
  readonly summary = signal<{ total: number; fullDay: number; partialDay: number; unspecified: number } | null>(null);
  @ViewChild(DashboardCrudPage) crudPage!: DashboardCrudPage;

  constructor(private translate: TranslateService) { }

  readonly selectedHoliday = signal<HolidayEntry | null>(null);
  onAdd() { this.selectedHoliday.set(null); this.visibelform.set(true); }
  onEdit(item: HolidayEntry) { this.selectedHoliday.set(item); this.visibelform.set(true); }
  readonly activeTab = signal('all');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');
  readonly filterParams = computed(() => {
    const params: Record<string, string> = {};
    if (this.activeTab() !== 'all') params['isFullDay'] = String(this.activeTab() === 'full');
    if (this.dateFrom()) params['dateFrom'] = this.dateFrom();
    if (this.dateTo()) params['dateTo'] = this.dateTo();
    return params;
  });
  setTab(value: string) { this.activeTab.set(value); }
  resetFilters() {
    this.activeTab.set('all');
    this.dateFrom.set('');
    this.dateTo.set('');
  }
  columns: IColumn[] = [];
  searchFields = ['date', 'endTime', 'startTime', 'name'];
  visibelform = signal<boolean>(false);

  ngOnInit() {
    this.columns = [
      { key: 'dashboard_v2_holiday_name', value: 'name' },
      { key: 'Date', value: 'date' },
      { key: 'dashboard_v2_holiday_type', value: 'isFullDay' },
      { key: 'dashboard_v2_holiday_time_range', value: 'period', sortable: false },
    ];
  }

  onHandelResponseSuccess() {
    this.crudPage.loadData();
  }
}
