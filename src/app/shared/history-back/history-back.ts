import { Location } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { isDashboardPreview, navigateDashboard } from '../../core/utils/dashboard-navigation';
import { DashIcon } from '../dash-icon/dash-icon';

@Component({
  selector: 'app-history-back',
  standalone: true,
  imports: [TranslateModule, DashIcon],
  template: `<button type="button" (click)="goBack()" [attr.aria-label]="'back' | translate">
    <app-dash-icon class="back-arrow" name="arrow-right-01" [size]="20" />
    <span>{{ 'back' | translate }}</span>
  </button>`,
  styleUrl: './history-back.scss',
})
export class HistoryBack {
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  goBack(): void {
    const previousUrl = this.router.lastSuccessfulNavigation?.previousNavigation?.finalUrl;
    const canGoBack = !isDashboardPreview(this.router.url)
      || (previousUrl != null && isDashboardPreview(this.router.serializeUrl(previousUrl)));
    if (window.history.length > 1 && canGoBack) {
      this.location.back();
      return;
    }
    navigateDashboard(this.router, ['/dashboard/content']);
  }
}
