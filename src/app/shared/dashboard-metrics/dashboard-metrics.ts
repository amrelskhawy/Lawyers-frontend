import { Component, Input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';

export interface DashboardMetric {
  label: string;
  value: number | null;
}

@Component({
  selector: 'app-dashboard-metrics',
  standalone: true,
  imports: [DecimalPipe, TranslateModule],
  template: `
    <div class="metrics" [attr.aria-busy]="loading" aria-live="polite">
      @for (card of cards; track card.label) {
        <article class="metric">
          <div class="metric-heading">
            <span>{{ card.label | translate }}</span>
            <span class="metric-icon" [attr.data-asset]="asset">
              <img [src]="'/assets/dashboard-v2/' + asset + '.png'" alt="" />
            </span>
          </div>
          <strong [class.skeleton]="loading">{{ loading || card.value === null ? '—' : (card.value | number:'1.0-0') }}</strong>
        </article>
      }
    </div>
  `,
  styleUrl: './dashboard-metrics.scss',
})
export class DashboardMetrics {
  @Input({ required: true }) cards: readonly DashboardMetric[] = [];
  @Input() asset: 'task' | 'holiday' | 'contract' | 'case-folder' = 'task';
  @Input() loading = false;
}
