import { Component, output, signal } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { DashIcon } from '../dash-icon/dash-icon';

/**
 * List filters: inline on desktop, behind one button as a bottom sheet on a phone
 * (Figma mobile list screens). Project the filter pills as content.
 */
@Component({
  selector: 'app-filter-sheet',
  standalone: true,
  imports: [TranslateModule, DashIcon],
  template: `
    <button type="button" class="filter-toggle" (click)="open.set(true)" [attr.aria-label]="'dashboard_v2_filters' | translate" [attr.aria-expanded]="open()">
      <app-dash-icon name="filter-horizontal" [size]="20" />
    </button>
    @if (open()) {<div class="sheet-backdrop" aria-hidden="true" (click)="open.set(false)"></div>}
    <div class="sheet" [class.open]="open()" (keydown.escape)="open.set(false)">
      <header class="sheet-head">
        <h2>{{ 'dashboard_v2_filters' | translate }}</h2>
        <button type="button" class="sheet-close" (click)="open.set(false)" [attr.aria-label]="'close' | translate"><app-dash-icon name="cancel-01" [size]="22" /></button>
      </header>
      <div class="sheet-body"><ng-content /></div>
      <footer class="sheet-actions">
        <button type="button" class="sheet-reset" (click)="cleared.emit()">{{ 'dashboard_v2_reset_filters' | translate }}</button>
        <button type="button" class="sheet-apply" (click)="open.set(false)">{{ 'dashboard_v2_apply_filters' | translate }}</button>
      </footer>
    </div>
  `,
  styleUrl: './filter-sheet.scss',
})
export class FilterSheet {
  readonly open = signal(false);
  /** The page owns the filter values, so it clears them. */
  readonly cleared = output<void>();
}
