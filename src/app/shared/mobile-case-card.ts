import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { DashboardLinkPipe } from './dashboard-link-pipe';
import { IDataCase } from '../core/Models/case.model';

type MobileCase = IDataCase & {
  customerName: string; caseTypeLabel: string; caseDegreeLabel: string;
  assignedConsultantName: string; assignedLawyerName: string;
  sourceLawyerName?: string; nextSessionDateFormatted?: string; caseDateFormatted?: string;
};

@Component({
  selector: 'app-mobile-case-card', standalone: true,
  imports: [RouterLink, TranslateModule, DashboardLinkPipe],
  template: `
    <article class="case-card">
      <header><div class="identity"><span class="avatar" aria-hidden="true"><i class="fa-regular fa-user"></i></span><div><h3>{{ item.customerName }}</h3><p>{{ item.caseTypeLabel }}</p></div></div>
        <div class="badges"><span class="status" [class.closed]="!!item.completedAt">{{ (item.completedAt ? 'case_state_closed' : 'case_state_open') | translate }}</span>@if (item.caseDegreeLabel) {<span class="degree">{{ item.caseDegreeLabel }}</span>}</div>
      </header>
      <div class="team"><div><span>{{ 'dashboard_v2_assigned_consultant' | translate }}</span><strong>{{ item.assignedConsultantName || '—' }}</strong></div><div><span>{{ 'dashboard_v2_responsible_lawyer' | translate }}</span><strong>{{ item.assignedLawyerName || '—' }}</strong></div></div>
      <div class="session"><div><span>{{ 'dashboard_v2_customer_source' | translate }}</span><strong>{{ item.sourceLawyerName || '—' }}</strong></div><div><span>{{ 'dashboard_v2_session_date' | translate }}</span><strong>{{ item.nextSessionDateFormatted || ('no_session_date' | translate) }}</strong></div></div>
      <a [routerLink]="['/dashboard/content/client-cases', item.id] | dashboardLink">{{ 'dashboard_v2_view_case' | translate }} <i class="fa-solid fa-arrow-left" aria-hidden="true"></i></a>
      <div class="case-actions"><ng-content /></div>
    </article>
  `,
  styles: `
    :host { display: block; } .case-card { background: #fff; border: 1px solid #dde0e5; border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 12px; color: #1f1f2d; }
    header, .identity, .badges { display: flex; align-items: center; } header { justify-content: space-between; gap: 12px; flex-wrap: wrap; }.identity { gap: 12px; min-width: 0; }.avatar { width: 36px; height: 36px; border-radius: 12px; background: #f5edda; color: #8a7033; display: grid; place-items: center; flex-shrink: 0; } h3,p { margin: 0; }h3 { font-size: 17px; font-weight: 600; }p { font-size: 13px; color: #6b7280; }.badges { gap: 8px; }.badges span { border-radius: 22px; padding: 8px 6px; font-size: 10px; font-weight: 600; }.status { background: #e6f4ec; color: #1f6b45; }.status.closed { background: #f4f4f7; color: #6b7280; }.degree { background: #eaf1fb; color: #1d4e89; }
    .team,.session { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }.team > div,.session > div { display: flex; flex-direction: column; gap: 3px; min-width: 0; }span { font-size: 12px; color: #6b7280; }strong { font-size: 14px; font-weight: 500; overflow-wrap: anywhere; }.session { background: #f8f9fa; border-radius: 12px; padding: 10px 12px; grid-template-columns: 1fr 2fr; }.session strong { font-size: 13px; }a { display: flex; gap: 12px; align-items: center; color: #8a7033; font-size: 14px; font-weight: 600; text-decoration: none; padding: 0 10px; }a:focus-visible { outline: 2px solid #8a7033; outline-offset: 3px; }.case-actions { border-top: 1px solid #f4f4f7; padding-top: 12px; }
    :host-context([dir=ltr]) a i { transform: rotate(180deg); }
  `,
})
export class MobileCaseCard { @Input({ required: true }) item!: MobileCase; }
