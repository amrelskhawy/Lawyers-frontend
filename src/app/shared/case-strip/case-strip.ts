import { Component, computed, input } from '@angular/core';
import { IDataCase, caseStatus, caseTypeLabel } from '../../core/Models/case.model';
import { formatDayMonthYear } from '../../core/utils/date-format';

/** The case a report belongs to: title, last update and status (Figma 1474:39867). */
@Component({
  selector: 'app-case-strip',
  standalone: true,
  template: `
    @if (caseData(); as current) {
      <h3>قضية {{ typeLabel() }}</h3>
      <span class="updated">آخر تحديث: {{ lastUpdate() }}</span>
      <span class="status" [attr.data-tone]="status().tone">{{ status().label }}</span>
    }
  `,
  styleUrl: './case-strip.scss',
})
export class CaseStrip {
  readonly caseData = input<IDataCase | null>(null);
  readonly typeLabel = computed(() => caseTypeLabel(this.caseData()));
  readonly status = computed(() => caseStatus(this.caseData()));
  readonly lastUpdate = computed(() => formatDayMonthYear(this.caseData()?.updatedAt) ?? '—');
}
