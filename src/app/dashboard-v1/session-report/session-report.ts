import { Component } from '@angular/core';
import { SessionReport as ReportController } from '../../layout-dashbord/session-report/session-report';

// V1 retains its template and styles while sharing persistence and permission rules.
@Component({
  selector: 'app-session-report',
  standalone: false,
  templateUrl: './session-report.html',
  styleUrl: './session-report.scss',
})
export class SessionReport extends ReportController {}
