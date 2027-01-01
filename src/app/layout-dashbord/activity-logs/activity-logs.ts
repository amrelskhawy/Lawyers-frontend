import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Data } from '../../core/Servies/data';
import { CASE_DEGREE_OPTIONS, CASE_TYPE_OPTIONS } from '../../core/Models/case.model';
import {
  ACTIVITY_ACTION_OPTIONS,
  ROLE_LABELS,
  activityActionLabel,
  activityResourceLabel,
} from '../../core/utils/activity-labels';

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

interface ActivitySummary {
  users: number;
  cases: number;
  customers: number;
  bookings: number;
}

interface DayGroup {
  key: string;
  label: string;
  logs: ActivityLog[];
}
type TypeTab = 'all' | 'cases' | 'tasks' | 'team';

/** Resources behind each timeline tab (sent to the API as a comma list). */
const TAB_RESOURCES: Record<Exclude<TypeTab, 'all'>, string[]> = {
  cases: [
    'Case',
    'SessionReport',
    'FieldVisitReport',
    'CaseAttachment',
    'LawyerFeesContract',
    'ContractPayment',
    'Reminder',
    'MemoReminder',
    'Signature',
  ],
  tasks: ['Task'],
  team: ['User', 'Organizer'],
};

/** The plural "area" shown at the end of each card (Figma: القضايا، الجلسات، المرفقات…). */
const RESOURCE_AREAS: Record<string, string> = {
  Case: 'القضايا',
  SessionReport: 'الجلسات',
  FieldVisitReport: 'تقارير الزيارة',
  CaseAttachment: 'المرفقات',
  LawyerFeesContract: 'عقود الأتعاب',
  ContractPayment: 'المالية',
  Reminder: 'التذكيرات',
  MemoReminder: 'التذكيرات',
  Signature: 'التوقيعات',
  Task: 'المهام',
  User: 'المستخدمون',
  Organizer: 'المستخدمون',
  Customer: 'العملاء',
  Booking: 'الحجوزات',
  Article: 'المقالات',
  Service: 'الخدمات',
  Holiday: 'الإجازات',
  WorkingDay: 'أيام العمل',
  Feedback: 'آراء العملاء',
  ConsultingRecord: 'الاستشارات',
};

const ACTION_ICONS: Record<string, string> = {
  CREATE: 'add-01',
  UPDATE: 'edit',
  DELETE: 'delete-02',
  DELETE_MANY: 'delete-02',
  ASSIGN: 'user-add-01',
  ACCEPT_ASSIGNMENT: 'tick-01',
  REJECT_ASSIGNMENT: 'cancel-01',
  UNASSIGN: 'cancel-01',
  SET_SESSION_DATE: 'calendar-01',
  SET_COMPLETION: 'tick-01',
  COMPLETE: 'tick-01',
  CONFIRM: 'tick-01',
  CANCEL: 'cancel-01',
  SEND_TO_CLIENT: 'message-multiple-01',
  SEND: 'message-multiple-01',
  BROADCAST: 'megaphone-01',
  GENERATE_PDF: 'file-01',
};
const DANGER_ACTIONS = new Set([
  'DELETE',
  'DELETE_MANY',
  'CANCEL',
  'REJECT_ASSIGNMENT',
  'REJECT',
  'UNASSIGN',
]);

const PERIODS = [
  { value: '', label: 'كل الفترات' },
  { value: 'today', label: 'اليوم' },
  { value: '7', label: 'آخر 7 أيام' },
  { value: '30', label: 'آخر 30 يومًا' },
  { value: 'month', label: 'هذا الشهر' },
];

const DETAIL_KEYS: Record<string, string> = {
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
  title: 'العنوان',
};
const DETAIL_VALUES: Record<string, string> = {
  UNASSIGNED: 'غير معين',
  PENDING: 'قيد الانتظار',
  ACCEPTED: 'مقبول',
  REJECTED: 'مرفوض',
  CONFIRMED: 'مؤكد',
  COMPLETED: 'مكتمل',
  CANCELLED: 'ملغي',
  SENT: 'تم الإرسال',
  FAILED: 'فشل',
  ...Object.fromEntries(CASE_TYPE_OPTIONS.map((o) => [o.value, o.label])),
  ...Object.fromEntries(CASE_DEGREE_OPTIONS.map((o) => [o.value, o.label])),
  ...ROLE_LABELS,
};
/** Detail keys whose value is an id or long text — not worth a pill. */
const HIDDEN_DETAIL_KEYS = new Set(['case', 'notes', 'email', 'phone']);

const arDate = new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura-nu-latn', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const arTime = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const arNumber = new Intl.NumberFormat('ar-EG-u-nu-latn');
const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Activity log — Figma "سجل النشاط · Timeline" (234:5125). */
@Component({
  selector: 'app-activity-logs',
  standalone: false,
  templateUrl: './activity-logs.html',
  styleUrl: './activity-logs.scss',
})
export class ActivityLogs implements OnInit {
  private readonly data = inject(Data);

  readonly summary = signal<ActivitySummary | null>(null);
  readonly logs = signal<ActivityLog[]>([]);
  readonly total = signal(0);
  readonly loading = signal(true);
  readonly page = signal(1);
  readonly limit = signal(10);

  readonly tab = signal<TypeTab>('all');
  readonly search = signal('');
  readonly action = signal('');
  readonly period = signal('');
  readonly userId = signal('');
  readonly from = signal('');
  readonly to = signal('');
  readonly caseNumber = signal('');
  readonly users = signal<{ id: string; name: string }[]>([]);
  readonly expanded = signal<Set<string>>(new Set());

  readonly periods = PERIODS;
  readonly roleLabels: Record<string, string | undefined> = ROLE_LABELS;
  readonly tabs: { value: TypeTab; label: string }[] = [
    { value: 'all', label: 'الكل' },
    { value: 'cases', label: 'القضايا' },
    { value: 'tasks', label: 'المهام' },
    { value: 'team', label: 'الفريق' },
  ];
  readonly actionOptions = ACTIVITY_ACTION_OPTIONS;

  readonly todayLabel = arDate.format(new Date()).replace('،', ' ·');
  readonly totalLabel = computed(() => arNumber.format(this.total()));
  readonly summaryCards = computed(() => {
    const summary = this.summary();
    return [
      { label: 'إجمالي المستخدمين', icon: 'user-group', value: summary?.users ?? 0 },
      { label: 'إجمالي القضايا', icon: 'folder-01', value: summary?.cases ?? 0 },
      { label: 'إجمالي العملاء', icon: 'user-02', value: summary?.customers ?? 0 },
      { label: 'إجمالي الحجوزات', icon: 'calendar-01', value: summary?.bookings ?? 0 },
    ];
  });
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  readonly rangeStart = computed(() => (this.total() ? (this.page() - 1) * this.limit() + 1 : 0));
  readonly rangeEnd = computed(() => Math.min(this.total(), this.page() * this.limit()));

  /** Logs of the current page grouped by calendar day (newest first, as returned). */
  readonly groups = computed<DayGroup[]>(() => {
    const today = dayKey(new Date());
    const yesterday = dayKey(new Date(Date.now() - 86_400_000));
    const groups: DayGroup[] = [];
    for (const log of this.logs()) {
      const date = new Date(log.createdAt);
      const key = dayKey(date);
      let group = groups[groups.length - 1];
      if (!group || group.key !== key) {
        const prefix = key === today ? 'اليوم · ' : key === yesterday ? 'أمس · ' : '';
        group = { key, label: prefix + arDate.format(date), logs: [] };
        groups.push(group);
      }
      group.logs.push(log);
    }
    return groups;
  });

  ngOnInit() {
    this.load();
    this.data.get<{ data: ActivitySummary }>('activity-logs/summary').subscribe({
      next: (res) => this.summary.set(res?.data ?? null),
      error: () => this.summary.set(null),
    });
    this.data
      .get<{
        data: { id: string; name?: string; nameAr?: string; nameEn?: string; email: string }[];
      }>('admin/users')
      .subscribe({
        next: (res) =>
          this.users.set(
            (res?.data ?? [])
              .map((u) => ({ id: u.id, name: u.nameAr || u.name || u.nameEn || u.email }))
              .sort((a, b) => a.name.localeCompare(b.name, 'ar')),
          ),
        error: () => {},
      });
  }

  load(reset = false) {
    if (reset) this.page.set(1);
    this.loading.set(true);
    const params: Record<string, any> = { page: this.page(), limit: this.limit() };
    if (this.tab() !== 'all')
      params['resource'] = TAB_RESOURCES[this.tab() as Exclude<TypeTab, 'all'>].join(',');
    if (this.action()) params['action'] = this.action();
    if (this.userId()) params['userId'] = this.userId();
    if (this.caseNumber().trim()) params['caseNumber'] = this.caseNumber().trim();
    if (this.search().trim()) params['search'] = this.search().trim();
    Object.assign(params, this.periodRange());

    this.data.get<any>('activity-logs', params).subscribe({
      next: (res) => {
        this.logs.set(res?.data?.logs ?? []);
        this.total.set(res?.data?.total ?? 0);
        this.expanded.set(
          new Set(
            this.logs()
              .slice(0, 1)
              .map((l) => l.id),
          ),
        );
        this.loading.set(false);
      },
      error: () => {
        this.logs.set([]);
        this.total.set(0);
        this.loading.set(false);
      },
    });
  }

  private periodRange(): { from?: string; to?: string } {
    if (this.from() || this.to())
      return { from: this.from() || undefined, to: this.to() || undefined };
    const now = new Date();
    switch (this.period()) {
      case 'today':
        return { from: dayKey(now), to: dayKey(now) };
      case '7':
        return { from: dayKey(new Date(now.getTime() - 6 * 86_400_000)), to: dayKey(now) };
      case '30':
        return { from: dayKey(new Date(now.getTime() - 29 * 86_400_000)), to: dayKey(now) };
      case 'month':
        return { from: dayKey(new Date(now.getFullYear(), now.getMonth(), 1)), to: dayKey(now) };
      default:
        return {};
    }
  }

  setTab(tab: TypeTab) {
    if (tab !== this.tab()) {
      this.tab.set(tab);
      this.load(true);
    }
  }
  setFilter(which: 'action' | 'period' | 'userId' | 'caseNumber', value: string) {
    this[which].set(value);
    if (which === 'period') {
      this.from.set('');
      this.to.set('');
    }
    this.load(true);
  }
  setDate(which: 'from' | 'to', value: string) {
    this[which].set(value);
    this.period.set('');
    if (this.from() && this.to() && this.from() > this.to()) {
      this[which === 'from' ? 'to' : 'from'].set(value);
    }
    this.load(true);
  }
  resetFilters() {
    this.action.set('');
    this.period.set('');
    this.userId.set('');
    this.from.set('');
    this.to.set('');
    this.caseNumber.set('');
    this.search.set('');
    this.load(true);
  }
  onSearch(value: string) {
    this.search.set(value);
    this.load(true);
  }
  goTo(page: number) {
    if (page >= 1 && page <= this.pageCount()) {
      this.page.set(page);
      this.load();
    }
  }
  changeLimit(limit: number) {
    this.limit.set(limit);
    this.load(true);
  }

  isOpen(id: string) {
    return this.expanded().has(id);
  }
  toggle(id: string) {
    const next = new Set(this.expanded());
    next.has(id) ? next.delete(id) : next.add(id);
    this.expanded.set(next);
  }

  // ── Presentation ──────────────────────────────────────────────────────
  count(n: number) {
    return arNumber.format(n);
  }
  time(iso: string) {
    return arTime.format(new Date(iso));
  }
  actionLabel(action: string) {
    return activityActionLabel(action);
  }
  actionIcon(action: string) {
    return ACTION_ICONS[action] ?? 'activity-02';
  }
  isDanger(action: string) {
    return DANGER_ACTIONS.has(action);
  }
  area(log: ActivityLog) {
    return RESOURCE_AREAS[log.resource] ?? activityResourceLabel(log.resource);
  }
  initials(name: string) {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join(' ');
  }

  /** Card title: the subject of the action, e.g. "قضية عمرو الشخاوي · #4471". */
  title(log: ActivityLog): string {
    const d = log.details ?? {};
    const ref = log.resourceId ? ` · #${log.resourceId.slice(0, 4).toUpperCase()}` : '';
    const subject = d['customer'] ?? d['name'] ?? d['title'] ?? d['service'] ?? null;
    if (log.resource === 'Case' && d['customer']) return `قضية ${d['customer']}${ref}`;
    return subject
      ? `${activityResourceLabel(log.resource)} · ${subject}`
      : `${activityResourceLabel(log.resource)}${ref}`;
  }

  /** One-line sentence describing what happened. */
  description(log: ActivityLog): string {
    const d = log.details ?? {};
    const what = activityResourceLabel(log.resource);
    switch (log.action) {
      case 'ASSIGN':
        return d['lawyer']
          ? `تم تعيين المحامي ${d['lawyer']} لمتابعة القضية.`
          : 'تم تعيين محامٍ لمتابعة القضية.';
      case 'ACCEPT_ASSIGNMENT':
        return 'وافق المحامي على التعيين وبدأت متابعة القضية.';
      case 'REJECT_ASSIGNMENT':
        return 'رفض المحامي التعيين على القضية.';
      case 'SET_SESSION_DATE':
        return 'تم تحديد موعد الجلسة القادمة.';
      case 'SET_COMPLETION':
        return 'تم إنهاء القضية وإغلاق ملفها.';
      case 'SEND_TO_CLIENT':
        return `تم إرسال ${what} إلى العميل.`;
      case 'CREATE':
        return `تم إنشاء ${what} جديد.`;
      case 'UPDATE':
        return `تم تعديل بيانات ${what}.`;
      case 'DELETE':
        return `تم حذف ${what}.`;
      case 'DELETE_MANY':
        return d['count']
          ? `تم حذف ${arNumber.format(Number(d['count']))} عناصر.`
          : 'تم حذف عدة عناصر.';
      default:
        return `${activityActionLabel(log.action)} · ${what}`;
    }
  }

  /** Detail pills shown when a card is expanded ("نوع القضية : إدارية"). */
  pills(log: ActivityLog): { text: string; tone: 'green' | 'neutral' }[] {
    return Object.entries(log.details ?? {})
      .filter(
        ([k, v]) =>
          v !== null &&
          v !== undefined &&
          v !== '' &&
          !HIDDEN_DETAIL_KEYS.has(k) &&
          typeof v !== 'object',
      )
      .map(([k, v]) => ({
        text: `${DETAIL_KEYS[k] ?? k} : ${DETAIL_VALUES[String(v)] ?? String(v)}`,
        tone:
          k === 'caseType' || k === 'caseDegree' || k === 'service'
            ? ('green' as const)
            : ('neutral' as const),
      }));
  }
}
