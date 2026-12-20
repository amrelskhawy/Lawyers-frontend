import { Component, EventEmitter, Input, Output } from '@angular/core';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';

export interface DashboardMetric {
  label: string;
  value: number | null;
  action?: string;
  active?: boolean;
}

@Component({
  selector: 'app-dashboard-metrics',
  standalone: true,
  imports: [DecimalPipe, TranslateModule, NgTemplateOutlet],
  template: `
    <div class="metrics" [attr.aria-busy]="loading" aria-live="polite">
      @for (card of cards; track card.label) {
        <ng-template #metricContent>
          <div class="metric-heading">
            <span>{{ card.label | translate }}</span>
            <span class="metric-icon" [attr.data-asset]="asset">
              <img [src]="'/assets/dashboard-v2/' + asset + '.png'" alt="" />
            </span>
          </div>
          <strong [class.skeleton]="loading">{{ loading || card.value === null ? '—' : (card.value | number:'1.0-0') }}</strong>
        </ng-template>
        @if (card.action) {
          <button type="button" class="metric metric-link" [class.active]="card.active" [attr.aria-pressed]="card.active ?? false" (click)="actionSelected.emit(card.action)"><ng-container *ngTemplateOutlet="metricContent" /></button>
        } @else {
          <article class="metric"><ng-container *ngTemplateOutlet="metricContent" /></article>
        }
      }
    </div>
  `,
  styleUrl: './dashboard-metrics.scss',
})
export class DashboardMetrics {
  @Output() actionSelected = new EventEmitter<string>();
  @Input({ required: true }) cards: readonly DashboardMetric[] = [];
  @Input() asset: 'task' | 'holiday' | 'contract' | 'case-folder' = 'task';
  @Input() loading = false;
}
