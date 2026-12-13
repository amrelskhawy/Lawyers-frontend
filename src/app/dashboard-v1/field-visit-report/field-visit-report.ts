import { Component } from '@angular/core';
import { FieldVisitReport as ReportController } from '../../layout-dashbord/field-visit-report/field-visit-report';

// V1 retains its template and styles while sharing persistence and permission rules.
@Component({
  selector: 'app-field-visit-report',
  standalone: false,
  templateUrl: './field-visit-report.html',
  styleUrl: './field-visit-report.scss',
})
export class FieldVisitReport extends ReportController {}
