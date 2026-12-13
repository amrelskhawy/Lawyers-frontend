import { Component } from '@angular/core';
import { LawyerFeesContract as ReportController } from '../../layout-dashbord/lawyer-fees-contract/lawyer-fees-contract';

// V1 retains its template and styles while sharing persistence and permission rules.
@Component({
  selector: 'app-lawyer-fees-contract',
  standalone: false,
  templateUrl: './lawyer-fees-contract.html',
  styleUrl: './lawyer-fees-contract.scss',
})
export class LawyerFeesContract extends ReportController {}
