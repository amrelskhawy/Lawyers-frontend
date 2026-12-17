import { Content } from '../content/content';
import { Component, inject, OnInit, signal, ViewChild } from '@angular/core';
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
  readonly filters = signal<{ isFullDay?: string; date?: string }>({});
  readonly tabs = [{ value: 'all', label: 'dashboard_v2_holidays_all' }, { value: 'full', label: 'dashboard_v2_holiday_full_day' }, { value: 'partial', label: 'dashboard_v2_holiday_period' }];
  setTab(value: string) { this.activeTab.set(value); this.filters.update(filters => ({ ...filters, isFullDay: value === 'all' ? undefined : String(value === 'full') })); }
  setDate(date: string) { this.filters.update(filters => ({ ...filters, date: date || undefined })); }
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
