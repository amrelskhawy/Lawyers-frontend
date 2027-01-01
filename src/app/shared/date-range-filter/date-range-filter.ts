import { FormsModule } from '@angular/forms';
import { SharedModule } from '../shared-module';
import { Component, ElementRef, inject, input, model, signal } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { DashIcon } from '../dash-icon/dash-icon';

/** "التاريخ" filter pill with a from/to panel. Values are `YYYY-MM-DD`, empty when unset. */
@Component({
  selector: 'app-date-range-filter',
  standalone: true,
  imports: [TranslateModule, DashIcon, FormsModule, SharedModule],
  host: { '(document:click)': 'closeOnOutsideClick($event)', '(keydown.escape)': 'open.set(false)' },
  template: `
    <button type="button" class="filter-pill" [class.active]="from() || to()" (click)="open.set(!open())" [attr.aria-expanded]="open()">
      <app-dash-icon name="calendar-01" [size]="14" />
      <span>{{ label() | translate }}</span>
      <app-dash-icon class="chevron" name="arrow-down-01" [size]="18" />
    </button>
    @if (open()) {
      <div class="date-panel" role="dialog" [attr.aria-label]="label() | translate">
        <label>{{ 'from' | translate }}<app-hijri-datepicker valueType="iso" [showClear]="true" [ngModel]="from()" (ngModelChange)="from.set($event ?? '')" /></label>
        <label>{{ 'dashboard_v2_to' | translate }}<app-hijri-datepicker valueType="iso" [showClear]="true" [ngModel]="to()" (ngModelChange)="to.set($event ?? '')" /></label>
        <div class="date-panel-actions">
          <button type="button" class="clear" (click)="clear()">{{ 'clear' | translate }}</button>
          <button type="button" class="apply" (click)="open.set(false)">{{ 'dashboard_v2_done' | translate }}</button>
        </div>
      </div>
    }
  `,
  styleUrl: './date-range-filter.scss',
})
export class DateRangeFilter {
  readonly label = input.required<string>();
  readonly from = model('');
  readonly to = model('');
  readonly open = signal(false);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);

  clear() {
    this.from.set('');
    this.to.set('');
    this.open.set(false);
  }

  closeOnOutsideClick(event: Event) {
    if (!event.composedPath().includes(this.host.nativeElement)) this.open.set(false);
  }
}
