import { Pipe, PipeTransform, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { dashboardCommands, dashboardPath } from '../core/utils/dashboard-navigation';

@Pipe({ name: 'dashboardLink', standalone: true })
export class DashboardLinkPipe implements PipeTransform {
  private readonly preview = inject(ActivatedRoute).snapshot.pathFromRoot
    .some(route => route.data['dashboardV2'] === true);

  transform(value: string | readonly unknown[] | null | undefined): string | unknown[] | null | undefined {
    if (Array.isArray(value)) return dashboardCommands(value, this.preview);
    if (typeof value === 'string') return dashboardPath(value, this.preview);
    return value == null ? value : dashboardCommands(value, this.preview);
  }
}
