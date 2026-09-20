import { Component, OnInit, signal, ViewChild } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { DashboardCrudPage } from '../dashboard-crud-page/dashboard-crud-page';
import { IColumn } from '../types/shared';
import { Data } from '../../core/Servies/data';
import { FeedbackStatus, IFeedback } from '../../core/Models/feedback.model';

/**
 * Feedback moderation queue. Approving a row is what makes it appear in the
 * public "Customer Feedback" section on the homepage.
 */
@Component({
  selector: 'app-feedback',
  standalone: false,
  templateUrl: './feedback.html',
  styleUrl: './feedback.scss',
})
export class Feedback implements OnInit {
  @ViewChild(DashboardCrudPage) crudPage!: DashboardCrudPage;

  columns: IColumn[] = [];
  searchFields = ['name', 'email', 'phone', 'message'];

  extraParams = signal<{ [key: string]: any }>({ status: 'PENDING' });
  activeScope = signal<'all' | FeedbackStatus>('PENDING');

  constructor(
    private translate: TranslateService,
    private Data: Data,
  ) {}

  ngOnInit() {
    this.columns = [
      { key: '#', value: 'index' },
      { key: this.translate.instant('name'), value: 'name', frozen: true },
      { key: this.translate.instant('email'), value: 'email' },
      { key: this.translate.instant('phone'), value: 'phone' },
      { key: this.translate.instant('FEEDBACK_MESSAGE_LABEL'), value: 'message' },
      { key: this.translate.instant('FEEDBACK_RATING_LABEL'), value: 'ratingLabel' },
      { key: this.translate.instant('feedback_status'), value: 'statusLabel' },
    ];
  }

  dataMapper = (item: IFeedback, index: number) => ({
    ...item,
    index: index + 1,
    ratingLabel: item.rating ? `${item.rating}/5` : '—',
    statusLabel: this.translate.instant(`feedback_status_${item.status}`),
  });

  setScope(scope: 'all' | FeedbackStatus) {
    this.activeScope.set(scope);
    this.extraParams.set(scope === 'all' ? {} : { status: scope });
  }

  onApprove(item: IFeedback) {
    this.Data.patch(`feedback/${item.id}/approve`, {}).subscribe(() => this.crudPage.loadData());
  }

  onReject(item: IFeedback) {
    this.Data.patch(`feedback/${item.id}/reject`, {}).subscribe(() => this.crudPage.loadData());
  }
}
