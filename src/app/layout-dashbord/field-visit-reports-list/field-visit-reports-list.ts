import { formatHijri } from '../../core/utils/hijri-format';
import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { formatDate } from '@angular/common';
import { Component, OnInit, signal, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { DashboardCrudPage } from '../dashboard-crud-page/dashboard-crud-page';
import { IFieldVisitReport } from '../../core/Models/field-visit-report.model';
import { IColumn } from '../types/shared';

@Component({
  selector: 'app-field-visit-reports-list',
  standalone: false,
  templateUrl: './field-visit-reports-list.html',
  styleUrl: './field-visit-reports-list.scss',
})
export class FieldVisitReportsList implements OnInit {
  @ViewChild(DashboardCrudPage) crudPage!: DashboardCrudPage;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private translate: TranslateService,
  ) { }

  caseId = signal<string>('');
  endpoint = signal<string>('');
  columns: IColumn[] = [];
  searchFields = ['reviewLawyer', 'reviewPlace', 'caseNumber', 'reviewDateFormatted'];

  dataMapper = (item: IFieldVisitReport, index: number) => ({
    ...item,
    index: index + 1,
    reviewDateFormatted: item.reviewDate
      ? formatHijri(item.reviewDate)
      : '—',
    createdAtFormatted: item.createdAt
      ? `${formatHijri(item.createdAt)} ${formatDate(item.createdAt, 'h:mm a', 'en-US')}`
      : '',
    statusLabel: item.sentToClientAt
      ? this.translate.instant('sent')
      : this.translate.instant('draft'),
  });

  ngOnInit() {
    const caseId = this.route.snapshot.paramMap.get('caseId') ?? '';
    this.caseId.set(caseId);
    this.endpoint.set(`field-visit-reports/by-case/${caseId}`);

    this.columns = [
      { key: '#', value: 'index' },
      { key: this.translate.instant('review_lawyer'), value: 'reviewLawyer' },
      { key: this.translate.instant('review_place'), value: 'reviewPlace' },
      { key: this.translate.instant('case_number'), value: 'caseNumber' },
      { key: this.translate.instant('review_date'), value: 'reviewDateFormatted' },
      { key: this.translate.instant('status'), value: 'statusLabel' },
      { key: this.translate.instant('created_at'), value: 'createdAtFormatted' },
    ];
  }

  onEdit(item: IFieldVisitReport) {
    navigateDashboard(this.router, [
      '/dashboard/content/field-visit-report',
      this.caseId(),
      item.id,
    ]);
  }

  onAddNew() {
    navigateDashboard(this.router, [
      '/dashboard/content/field-visit-report',
      this.caseId(),
      'new',
    ]);
  }

  back() {
    navigateDashboard(this.router, ['/dashboard/content/client-cases']);
  }

  onHandelResponseSuccess() {
    this.crudPage?.loadData();
  }
}
