import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { Component, OnInit, signal, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { DashboardCrudPage } from '../dashboard-crud-page/dashboard-crud-page';
import { CASE_DEGREE_OPTIONS } from '../../core/Models/case.model';
import { IColumn } from '../types/shared';

export interface IUser {
  id: string;
  name: string;
  nameAr: string | null;
  nameEn: string | null;
  email: string;
  phone: string | null;
  location: string | null;
  picture: string | null;
  role: string;
  isVerified: boolean;
  /** Whether the user currently has an active (unexpired, not logged-out) session. */
  isLoggedIn?: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
  acceptedCasesCount?: number;
  /** Accepted cases broken down by litigation degree (UNASSIGNED = no degree set). */
  acceptedCasesByDegree?: Record<string, number>;
  /** Accepted cases that are now closed (completed). */
  closedCasesCount?: number;
}

@Component({
  selector: 'app-users',
  standalone: false,
  templateUrl: './users.html',
  styleUrl: './users.scss',
})
export class Users implements OnInit {
  @ViewChild(DashboardCrudPage) crudPage!: DashboardCrudPage;

  constructor(
    private translate: TranslateService,
    private router: Router,
  ) { }

  columns: IColumn[] = [];
  searchFields = ['name', 'nameAr', 'nameEn', 'email', 'phone', 'role'];
  private _visibleForm = signal<boolean>(false);
  get visibleForm() { return this._visibleForm(); }
  set visibleForm(v: boolean) { this._visibleForm.set(v); }
  editingUser = signal<IUser | null>(null);

  readonly roleOptions = [
    { label: 'feedback_scope_all', value: '' },
    { label: 'dashboard_v2_administrator', value: 'ADMIN' },
    { label: 'dashboard_v2_moderator', value: 'MODERATOR' },
    { label: 'موظف استقبال', value: 'RECEPTIONIST' },
    { label: 'dashboard_v2_lawyer', value: 'LAWYER' },
    { label: 'dashboard_v2_legal_consultant', value: 'CONSULTANT' },
  ];
  activeRoleFilter = signal<string>('');
  userQueryParams = signal<{ role: string }>({ role: '' });

  get endpoint() {
    return 'admin/users';
  }

  get broadcastFilters() {
    return this.crudPage?.getActiveFilters() ?? { role: this.activeRoleFilter() };
  }
  broadcastVisible = signal(false);

  dataMapper = (item: IUser, index: number) => ({
    ...item,
    index: index + 1,
    displayName: item.nameAr || item.name,
    roleLabel: this.translate.instant(this.roleLabelMap[item.role] ?? item.role),
    degreeBadges: this.buildDegreeBadges(item.acceptedCasesByDegree),
  });

  /** Colored per-degree count badges shown next to the total; zero counts are hidden. */
  private buildDegreeBadges(byDegree?: Record<string, number>) {
    if (!byDegree) return [];
    const entries = [
      ...CASE_DEGREE_OPTIONS.map((o) => ({ key: o.value as string, label: o.label, color: o.color })),
      { key: 'UNASSIGNED', label: 'not_set', color: '#64748b' },
    ];
    return entries
      .map((e) => ({ ...e, count: byDegree[e.key] ?? 0 }))
      .filter((e) => e.count > 0);
  }

  readonly roleLabelMap: Record<string, string> = {
    ADMIN: 'dashboard_v2_administrator',
    MODERATOR: 'dashboard_v2_moderator',
    RECEPTIONIST: 'موظف استقبال',
    LAWYER: 'dashboard_v2_lawyer',
    CONSULTANT: 'dashboard_v2_legal_consultant',
  };

  ngOnInit() {
    this.columns = [
      { key: '#', value: 'index' },
      { key: this.translate.instant('user_name_ar'), value: 'displayName' },
      { key: this.translate.instant('user_name_en'), value: 'nameEn' },
      { key: this.translate.instant('email'), value: 'email' },
      { key: this.translate.instant('phone'), value: 'phone' },
      { key: this.translate.instant('role'), value: 'roleLabel' },
      { key: this.translate.instant('dashboard_v2_assigned_cases'), value: 'acceptedCasesCount', sortable: false },
      { key: this.translate.instant('status'), value: 'isLoggedIn', sortable: false },
    ];
  }

  openCreate() {
    this.editingUser.set(null);
    this.visibleForm = true;
  }

  openEdit(item: IUser) {
    this.editingUser.set(item);
    this.visibleForm = true;
  }

  onSaved() {
    this.visibleForm = false;
    this.crudPage?.refresh();
  }

  setRoleFilter(role: string) {
    this.activeRoleFilter.set(role);
    this.userQueryParams.set({ role });
  }

  openBroadcast() {
    this.broadcastVisible.set(true);
  }

  /**
   * Open the cases page filtered to the cases assigned to this user. The backend
   * `lawyerId` filter matches either the lawyer (preferredLawyerId) or consultant
   * (consultantId) slot, so a single param covers both LAWYER and CONSULTANT rows.
   * Pass a `degree` (e.g. from a per-degree badge) to also scope to that litigation
   * degree — "UNASSIGNED" is understood by the backend as "no degree set".
   */
  goToUserCases(row: IUser, degree?: string) {
    const queryParams: { [key: string]: any } = {
      lawyerId: row.id,
      assigneeName: row.nameAr || row.name,
    };
    if (degree) queryParams['caseDegree'] = degree;
    navigateDashboard(this.router, ['/dashboard/content/client-cases'], { queryParams });
  }

  /** Open the cases page filtered to this user's closed (completed) cases. */
  goToUserClosedCases(row: IUser) {
    navigateDashboard(this.router, ['/dashboard/content/client-cases'], {
      queryParams: {
        lawyerId: row.id,
        assigneeName: row.nameAr || row.name,
        onlyClosed: 'true',
      },
    });
  }
}
