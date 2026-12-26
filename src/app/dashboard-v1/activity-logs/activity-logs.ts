import { ACTIVITY_ACTION_OPTIONS, ACTIVITY_RESOURCE_OPTIONS, activityActionLabel, activityResourceLabel } from '../../core/utils/activity-labels';
import { Component, OnInit, signal, computed } from '@angular/core';
import { Data } from '../../core/Servies/data';
import { CASE_DEGREE_OPTIONS, CASE_TYPE_OPTIONS, IDataCase } from '../../core/Models/case.model';

interface ActivityLog {
  id: string;
  action: string;
  resource: string;
  resourceId: string | null;
  details: Record<string, any> | null;
  ipAddress: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string; role: string };
}

interface Stats {
  bookings: number;
  cases: number;
  customers: number;
  users: number;
}

@Component({
  selector: 'app-activity-logs',
  standalone: false,
  templateUrl: './activity-logs.html',
  styleUrl: './activity-logs.scss',
})
export class ActivityLogs implements OnInit {
  constructor(private data: Data) {}

  logs = signal<ActivityLog[]>([]);
  stats = signal<Stats>({ bookings: 0, cases: 0, customers: 0, users: 0 });
  /** Per-degree case counts shown under the total inside the cases stat card. */
  caseDegreeCounts = signal<{ label: string; color: string; count: number }[]>([]);
  loading = signal<boolean>(true);
  total = signal<number>(0);
  page = signal<number>(1);
  limit = 30;

  filterAction = signal<string>('');
  filterResource = signal<string>('');
  expandedId = signal<string | null>(null);

  readonly actionOptions = ACTIVITY_ACTION_OPTIONS;
  readonly resourceOptions = ACTIVITY_RESOURCE_OPTIONS;

  ngOnInit() {
    this.loadLogs();
    this.loadStats();
  }

  loadLogs(reset = false) {
    if (reset) this.page.set(1);
    this.loading.set(true);
    const params: any = { page: this.page(), limit: this.limit };
    if (this.filterAction()) params.action = this.filterAction();
    if (this.filterResource()) params.resource = this.filterResource();

    this.data.get<any>('activity-logs', params).subscribe({
      next: (res) => {
        const incoming: ActivityLog[] = res.data?.logs ?? [];
        if (this.page() === 1) {
          this.logs.set(incoming);
        } else {
          this.logs.update((prev) => [...prev, ...incoming]);
        }
        this.total.set(res.data?.total ?? 0);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  loadStats() {
    Promise.all([
      this.data.get<any>('bookings').toPromise(),
      this.data.get<any>('cases').toPromise(),
      this.data.get<any>('customers').toPromise(),
      this.data.get<any>('admin/users').toPromise(),
    ]).then(([b, c, cu, u]) => {
      this.stats.set({
        bookings: b?.data?.length ?? 0,
        cases: c?.data?.length ?? 0,
        customers: cu?.data?.length ?? 0,
        users: u?.data?.length ?? 0,
      });

      const cases: IDataCase[] = c?.data ?? [];
      // Show every litigation degree (incl. zero-count ones) so the breakdown is complete.
      this.caseDegreeCounts.set([
        ...CASE_DEGREE_OPTIONS.map((o) => ({
          label: o.label,
          color: o.color,
          count: cases.filter((x) => x.caseDegree === o.value).length,
        })),
        {
          label: 'غير محدد',
          color: '#64748b',
          count: cases.filter((x) => !x.caseDegree).length,
        },
      ]);
    });
  }

  applyFilters() {
    this.loadLogs(true);
  }

  clearFilters() {
    this.filterAction.set('');
    this.filterResource.set('');
    this.loadLogs(true);
  }

  loadMore() {
    this.page.update((p) => p + 1);
    this.loadLogs();
  }

  toggleExpand(id: string) {
    this.expandedId.set(this.expandedId() === id ? null : id);
  }

  get hasMore(): boolean {
    return this.logs().length < this.total();
  }

  /** Arabic labels for the detail-pill keys logged by the backend. */
  private readonly detailKeyLabels: Record<string, string> = {
    customer: 'العميل',
    caseType: 'نوع القضية',
    caseDegree: 'درجة القضية',
    assignmentStatus: 'حالة التعيين',
    lawyer: 'المحامي',
    service: 'الخدمة',
    status: 'الحالة',
    amount: 'المبلغ',
    name: 'الاسم',
    phone: 'الجوال',
    email: 'البريد الإلكتروني',
    role: 'الدور',
    case: 'القضية',
    caseNumber: 'رقم القضية',
    notes: 'ملاحظات',
    count: 'العدد',
  };

  /** Arabic labels for the role badge + enum values appearing in detail pills. */
  readonly roleLabels: Record<string, string> = {
    ADMIN: 'مدير',
    MODERATOR: 'مشرف',
    RECEPTIONIST: 'موظف استقبال',
    LAWYER: 'محامي',
    CONSULTANT: 'مستشار قانوني',
  };

  private readonly detailValueLabels: Record<string, string> = {
    // Assignment / booking / reminder statuses
    UNASSIGNED: 'غير معين',
    PENDING: 'قيد الانتظار',
    ACCEPTED: 'مقبول',
    REJECTED: 'مرفوض',
    CONFIRMED: 'مؤكد',
    COMPLETED: 'مكتمل',
    CANCELLED: 'ملغي',
    SENT: 'تم الإرسال',
    FAILED: 'فشل',
    // Case types + litigation degrees (from the shared option lists)
    ...Object.fromEntries(CASE_TYPE_OPTIONS.map((o) => [o.value, o.label])),
    ...Object.fromEntries(CASE_DEGREE_OPTIONS.map((o) => [o.value, o.label])),
    // Roles
    ...this.roleLabels,
  };

  detailEntries(details: Record<string, any> | null): { key: string; value: string }[] {
    if (!details) return [];
    return Object.entries(details)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([k, v]) => ({
        key: this.detailKeyLabels[k] ?? k,
        value: this.detailValueLabels[String(v)] ?? String(v),
      }));
  }

  resourceLabel(log: ActivityLog): string {
    const d = log.details;
    if (!d) return log.resourceId ? `#${log.resourceId.slice(0, 8)}` : '';
    const name = d['customer'] ?? d['name'] ?? d['case'] ?? null;
    if (name) return name;
    if (log.resourceId) return `#${log.resourceId.slice(0, 8)}`;
    return '';
  }

  actionLabel(action: string): string { return activityActionLabel(action); }

  resourceTypeLabel(resource: string): string { return activityResourceLabel(resource); }

  actionIcon(action: string): string {
    const map: Record<string, string> = {
      CREATE: 'fa-solid fa-plus',
      UPDATE: 'fa-solid fa-pen',
      DELETE: 'fa-solid fa-trash',
      LIST: 'fa-solid fa-list',
      VIEW: 'fa-solid fa-eye',
      ASSIGN: 'fa-solid fa-user-plus',
      ACCEPT_ASSIGNMENT: 'fa-solid fa-check',
      REJECT_ASSIGNMENT: 'fa-solid fa-xmark',
      CONFIRM: 'fa-solid fa-circle-check',
      COMPLETE: 'fa-solid fa-flag-checkered',
      CANCEL: 'fa-solid fa-ban',
      GENERATE_PDF: 'fa-solid fa-file-pdf',
      SEND_TO_CLIENT: 'fa-solid fa-paper-plane',
    };
    return map[action] ?? 'fa-solid fa-circle-dot';
  }

  actionClass(action: string): string {
    if (['CREATE', 'CONFIRM', 'ACCEPT_ASSIGNMENT'].includes(action)) return 'action-create';
    if (['DELETE', 'CANCEL', 'REJECT_ASSIGNMENT'].includes(action)) return 'action-delete';
    if (['UPDATE', 'ASSIGN'].includes(action)) return 'action-update';
    if (['SEND_TO_CLIENT', 'GENERATE_PDF'].includes(action)) return 'action-send';
    return 'action-default';
  }

  formatDate(iso: string): string {
    return new Date(iso).toLocaleString('ar-SA-u-nu-latn', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  }
}
